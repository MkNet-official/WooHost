import { DurableObject } from "cloudflare:workers";
import type { Env, SiteRecord } from "./types";

const PORT = 80;
const ROOT = "/var/www/html";
const BOOT_TIMEOUT_MS = 120_000;
const MAX_UPLOAD_BYTES = 45 * 1024 * 1024;

type ExecResult = { stdout: string; stderr: string; exitCode: number };

/**
 * One Durable Object per site. Owns the Container lifecycle, snapshot-based
 * persistence, R2 off-site backups, file/DB management and WP-CLI execution.
 */
export class WooSite extends DurableObject<Env> {
  private starting: Promise<boolean> | undefined;
  private monitoring: Promise<void> | undefined;
  private lastActive = 0;
  private startedAt: number | null = null;
  private lastConfigKey: string | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    if (ctx.container?.running) {
      this.lastActive = Date.now();
      this.observeExit();
      ctx.blockConcurrencyWhile(async () => {
        await ctx.container!.setInactivityTimeout(10 * 60 * 1000);
        await this.scheduleSleepAlarm();
      });
    }
  }

  private get c() { return this.ctx.container!; }
  private get freeMode(): boolean { return !!this.env.ORIGIN_URL; }
  private get siteId(): string { return this.ctx.id.name ?? this.ctx.id.toString(); }

  /** Authenticated fetch to the free-plan PHP origin's agent. */
  private originUrl(path: string): string {
    return `${(this.env.ORIGIN_URL || "").replace(/\/+$/, "")}${path}`;
  }
  private originHeaders(): Record<string, string> {
    const h: Record<string, string> = { "X-WooHost-Token": this.env.ORIGIN_TOKEN || "" };
    if (this.env.ORIGIN_ACCESS_CLIENT_ID && this.env.ORIGIN_ACCESS_CLIENT_SECRET) {
      h["CF-Access-Client-Id"] = this.env.ORIGIN_ACCESS_CLIENT_ID;
      h["CF-Access-Client-Secret"] = this.env.ORIGIN_ACCESS_CLIENT_SECRET;
    }
    return h;
  }
  private async originFetch(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(this.originUrl(path), {
      ...init,
      headers: { ...this.originHeaders(), ...(init.headers || {}) },
    });
  }

  private async meta(): Promise<SiteRecord | null> {
    return this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main")).getSite(this.siteId);
  }

  private observeExit(): void {
    if (this.monitoring) return;
    this.monitoring = this.c.monitor()
      .catch((e: unknown) => console.error(`[${this.siteId}] container failed:`, e))
      .finally(() => { this.monitoring = undefined; });
    this.ctx.waitUntil(this.monitoring);
  }

  private idleMs(): number {
    const n = Number(this.env.IDLE_MS);
    return Number.isFinite(n) && n > 0 ? n : 300_000;
  }

  private async scheduleSleepAlarm(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + this.idleMs());
  }

  // -------------------------------------------------------------------------
  // Container boot / readiness / snapshot persistence
  // -------------------------------------------------------------------------
  private async waitForHealth(timeoutMs: number): Promise<boolean> {
    if (this.freeMode) {
      try {
        const res = await this.originFetch("/__woohost-agent/health", {
          signal: AbortSignal.timeout(5000),
        });
        return res.ok;
      } catch { return false; }
    }
    const deadline = Date.now() + timeoutMs;
    const port = this.c.getTcpPort(PORT);
    while (Date.now() < deadline) {
      try {
        const res = await port.fetch("http://container/healthz", { signal: AbortSignal.timeout(1500) });
        await res.body?.cancel();
        if (res.ok) return true;
      } catch { /* port not listening yet */ }
      await scheduler.wait(400);
    }
    return false;
  }

  private ensureReady(): Promise<boolean> {
    this.starting ??= this.doStart().finally(() => { this.starting = undefined; });
    return this.starting;
  }

  private async doStart(): Promise<boolean> {
    const record = await this.meta();
    if (this.freeMode) {
      const ok = await this.waitForHealth(15_000);
      if (ok) {
        this.startedAt ??= Date.now();
        await this.ctx.storage.put("lastReadyAt", Date.now());
        if (record) await this.applyHostConfig(record);
      }
      return ok;
    }
    if (!this.c) throw new Error("کانتینر برای این Durable Object پیکربندی نشده است");
    const instance = record?.instanceType || (this.env.INSTANCE_TYPE as SiteRecord["instanceType"]) || "standard-1";
    const phpVersion = record?.phpVersion || "php83";
    const imageKey = phpVersion in (this.c.images as Record<string, string>)
      ? phpVersion : "php83";
    const snapshotId =
      (await this.ctx.storage.get<string>("activeSnapshot")) ?? record?.snapshotId ?? null;

    if (!this.c.running) {
      const startOpts: Record<string, unknown> = {
        instance,
        enableInternet: true,
        env: {
          SITE_TITLE: record?.name ?? "My WooCommerce Store",
          ADMIN_USER: record?.adminUser ?? "admin",
          ADMIN_PASS: record?.adminPass ?? "woohost",
          ADMIN_EMAIL: `admin@${this.siteId}.woohost.local`,
          SITE_URL: "http://localhost",
        },
      };
      if (snapshotId) startOpts.containerSnapshot = { id: snapshotId };
      else startOpts.image = (this.c.images as Record<string, string>)[imageKey];
      this.c.start(startOpts as Parameters<typeof this.c.start>[0]);
      this.observeExit();
      this.startedAt = Date.now();
    }

    await this.c.setInactivityTimeout(10 * 60 * 1000);
    const ok = await this.waitForHealth(BOOT_TIMEOUT_MS);
    if (ok) {
      await this.ctx.storage.put("lastReadyAt", Date.now());
      await this.touchActivity();
      // Apply host-managed config that lives in the DO (SMTP, maintenance file).
      if (record) await this.applyHostConfig(record);
    }
    return ok;
  }

  private async syncAdminPassword(record: SiteRecord): Promise<void> {
    // Free mode: the origin installs WordPress with its own ADMIN_PASS env on
    // first boot, while the panel displays record.adminPass. Sync once per
    // password (tracked by hash in DO storage) so the displayed password works.
    const digest = await crypto.subtle.digest(
      "SHA-256", new TextEncoder().encode(record.adminPass));
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    if ((await this.ctx.storage.get<string>("adminPassHash")) === hash) return;
    const res = await this.exec([
      "wp", "user", "update", "1", `--user_pass=${record.adminPass}`, "--allow-root",
    ]);
    if (res.exitCode === 0) await this.ctx.storage.put("adminPassHash", hash);
  }

  private async applyHostConfig(record: SiteRecord): Promise<void> {
    const configKey = JSON.stringify({
      smtp: record.smtp ?? null, maintenance: !!record.maintenance, adminPass: record.adminPass,
    });
    if (configKey === this.lastConfigKey) return;
    try {
      const smtp = {
        enabled: !!record.smtp?.enabled,
        host: record.smtp?.host ?? "",
        port: record.smtp?.port ?? 587,
        user: record.smtp?.user ?? "",
        pass: record.smtp?.pass ?? "",
        secure: record.smtp?.secure ?? "tls",
        from: record.smtp?.from ?? "",
        fromName: record.smtp?.fromName ?? "",
      };
      await this.exec([
        "php", "-r",
        `file_put_contents('/var/www/html/wp-content/woohost-smtp.json', json_encode(json_decode(stream_get_contents(STDIN), true), JSON_PRETTY_PRINT));`,
      ], { stdin: JSON.stringify(smtp) });
      if (record.maintenance) {
        await this.exec(["touch", `${ROOT}/.woohost-maintenance`]);
      } else {
        await this.exec(["rm", "-f", `${ROOT}/.woohost-maintenance`]);
      }
      if (this.freeMode) await this.syncAdminPassword(record);
      this.lastConfigKey = configKey;
    } catch (e) {
      console.warn(`[${this.siteId}] applyHostConfig:`, e);
    }
  }

  private async touchActivity(): Promise<void> {
    this.lastActive = Date.now();
    await this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main"))
      .updateSite(this.siteId, { lastActiveAt: this.lastActive });
    if (!this.freeMode) await this.scheduleSleepAlarm();
  }

  /** Snapshot writable root filesystem (files + SQLite DB). */
  async snapshotContainer(name: string): Promise<{ id: string; size: number }> {
    // Free mode has no container snapshots; use full R2 archive as a snapshot.
    if (this.freeMode) {
      const b = await this.backupToR2("Manual");
      return { id: b.key, size: b.size };
    }
    const snap = await this.c.snapshotContainer({ name });
    await this.ctx.storage.put("activeSnapshot", snap.id);
    await this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main")).updateSite(this.siteId, {
      snapshotId: snap.id,
      snapshotAt: Date.now(),
    });
    return { id: snap.id, size: snap.size };
  }

  async snapshotAndSleep(): Promise<{ id: string; size: number } | null> {
    if (this.freeMode) return null;
    if (!this.c.running) return null;
    if (!(await this.waitForHealth(15_000))) return null;
    const snap = await this.snapshotContainer(`${this.siteId}-sleep-${Date.now()}`);
    await this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main")).addSnapshot({
      id: crypto.randomUUID(), siteId: this.siteId,
      name: "بکاپ خودکار (پیش از خواب)", snapshotId: snap.id,
      size: snap.size, createdAt: Date.now(),
    });
    return snap;
  }

  async alarm(): Promise<void> {
    if (this.freeMode) { await this.ctx.storage.deleteAlarm(); return; }
    const last = this.lastActive || (await this.ctx.storage.get<number>("lastReadyAt")) || 0;
    const elapsed = Date.now() - last;
    if (this.c.running && elapsed >= this.idleMs()) {
      try {
        await this.snapshotAndSleep();
        await this.c.destroy("idle-snapshot-sleep");
        await this.ctx.storage.deleteAlarm();
      } catch (e) {
        console.error(`[${this.siteId}] snapshot/sleep failed:`, e);
      }
    } else if (this.c.running) {
      await this.scheduleSleepAlarm();
    }
  }

  // -------------------------------------------------------------------------
  // Command execution inside the container
  // -------------------------------------------------------------------------
  private async exec(cmd: string[], opts: {
    cwd?: string;
    stdin?: string;
    stdinStream?: ReadableStream<Uint8Array>;
    signal?: AbortSignal;
  } = {}): Promise<ExecResult> {
    if (this.freeMode) return this.originExec(cmd, opts);
    if (!this.c.running) throw new Error("کانتینر متوقف است؛ ابتدا سایت را بیدار کنید");
    const proc = await this.c.exec(cmd, {
      cwd: opts.cwd ?? ROOT,
      stdin: opts.stdin !== undefined || opts.stdinStream ? "pipe" : undefined,
      stderr: "combined",
      signal: opts.signal,
    });
    if (proc.stdin) {
      const writer = proc.stdin.getWriter();
      if (opts.stdinStream) {
        const reader = opts.stdinStream.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) await writer.write(value);
          }
        } finally { reader.releaseLock(); }
      } else if (opts.stdin !== undefined) {
        await writer.write(new TextEncoder().encode(opts.stdin));
      }
      await writer.close();
    }
    const out = await proc.output();
    return {
      stdout: new TextDecoder().decode(out.stdout),
      stderr: "",
      exitCode: out.exitCode,
    };
  }

  private async originExec(cmd: string[], opts: {
    cwd?: string;
    stdin?: string;
    signal?: AbortSignal;
  } = {}): Promise<ExecResult> {
    const res = await this.originFetch("/__woohost-agent/exec", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cmd, cwd: opts.cwd ?? ROOT, stdin: opts.stdin ?? "" }),
      signal: opts.signal,
    });
    const data = await res.json<ExecResult & { error?: string }>();
    if (!res.ok) throw new Error(data.error || `Origin exec failed (${res.status})`);
    return { stdout: data.stdout ?? "", stderr: data.stderr ?? "", exitCode: data.exitCode ?? 1 };
  }

  private async uploadTo(path: string, stream: ReadableStream<Uint8Array>): Promise<void> {
    if (this.freeMode) {
      const res = await this.originFetch(
        `/__woohost-agent/upload?path=${encodeURIComponent(path)}`,
        { method: "POST", body: stream },
      );
      if (!res.ok) throw new Error("آپلود فایل به origin ناموفق بود");
      await res.body?.cancel();
      return;
    }
    await this.exec(["php", "-r",
      `file_put_contents($argv[1], stream_get_contents(STDIN));`, path], { stdinStream: stream });
  }

  private async downloadFrom(path: string): Promise<ReadableStream<Uint8Array>> {
    if (this.freeMode) {
      const res = await this.originFetch(
        `/__woohost-agent/download?path=${encodeURIComponent(path)}`,
      );
      if (!res.ok || !res.body) throw new Error("دانلود فایل از origin ناموفق بود");
      return res.body;
    }
    const file = await this.c.getTcpPort(PORT).fetch(`http://container${path}`);
    if (!file.ok || !file.body) throw new Error("خواندن فایل بکاپ ناموفق بود");
    return file.body;
  }

  private async proxy(fwd: Request): Promise<Response> {
    if (this.freeMode) {
      const u = new URL(fwd.url);
      const headers = new Headers(fwd.headers);
      // Never forward visitor-supplied agent/Access credentials to the origin;
      // the Worker re-adds its own service-token headers below when configured.
      headers.delete("X-WooHost-Token");
      headers.delete("CF-Access-Client-Id");
      headers.delete("CF-Access-Client-Secret");
      if (this.env.ORIGIN_ACCESS_CLIENT_ID && this.env.ORIGIN_ACCESS_CLIENT_SECRET) {
        headers.set("CF-Access-Client-Id", this.env.ORIGIN_ACCESS_CLIENT_ID);
        headers.set("CF-Access-Client-Secret", this.env.ORIGIN_ACCESS_CLIENT_SECRET);
      }
      return fetch(this.originUrl(u.pathname + u.search), {
        method: fwd.method,
        headers,
        body: fwd.body,
        redirect: "manual",
      });
    }
    return this.c.getTcpPort(PORT).fetch(fwd);
  }

  /** Rejects any path that escapes /var/www/html. */
  private safePath(input: string): string {
    const clean = input.replace(/^\/+/, "");
    if (clean.includes("\0") || clean.split("/").some((p) => p === "..")) {
      throw new Error("مسیر نامعتبر است");
    }
    return clean ? `${ROOT}/${clean}` : ROOT;
  }

  // -------------------------------------------------------------------------
  // Full archive export / restore (used by R2 backups and PHP switching)
  // -------------------------------------------------------------------------
  private async makeFullArchive(): Promise<{ stream: ReadableStream<Uint8Array>; cleanup: () => Promise<void> }> {
    const ok = await this.ensureReady();
    if (!ok) throw new Error("سایت آماده نشد");
    const res = await this.exec([
      "bash", "-lc",
      `cd ${ROOT} && rm -f wp-content/.woohost-full.zip &&
       zip -rq wp-content/.woohost-full.zip . -x 'wp-content/.woohost-full.zip' 'wp-content/cache/*' &&
       echo ok`,
    ]);
    if (!res.stdout.includes("ok")) throw new Error("ساخت آرشیو بکاپ ناموفق بود: " + res.stdout);
    const stream = await this.downloadFrom("/wp-content/.woohost-full.zip");
    return {
      stream,
      cleanup: () => this.exec(["rm", "-f", `${ROOT}/wp-content/.woohost-full.zip`]).then(() => {}),
    };
  }

  /** Export full site (files + wp-config + SQLite DB) and store it in R2. */
  async backupToR2(kind: "Scheduled" | "Manual" | "Pre-deploy" | "Pre-restore" | "PHP change" = "Manual"): Promise<R2BackupResult> {
    if (!this.env.BACKUPS) throw new Error("R2 bucket (woohost-backups) متصل نیست");
    const { stream, cleanup } = await this.makeFullArchive();
    const ts = Date.now();
    const key = `sites/${this.siteId}/${ts}.zip`;
    try {
      const obj = await this.env.BACKUPS.put(key, stream, {
        httpMetadata: { contentType: "application/zip" },
        customMetadata: {
          siteId: this.siteId,
          kind,
          createdAt: String(ts),
        },
      });
      const recId = crypto.randomUUID();
      const size = Number(obj.size ?? 0);
      await this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main")).addR2Backup({
        id: recId, siteId: this.siteId, key,
        name: `${kind} · ${new Date(ts).toLocaleString("fa-IR")}`,
        size, createdAt: ts, kind,
      });
      await this.pruneR2Backups();
      return { id: recId, key, size };
    } finally {
      await cleanup().catch(() => {});
    }
  }

  private async pruneR2Backups(): Promise<void> {
    const reg = this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main"));
    const list = await reg.listR2Backups(this.siteId);
    const max = Math.max(1, Number(this.env.MAX_BACKUPS_PER_SITE) || 30);
    // Never prune the most recent backup.
    for (const old of list.slice(max)) {
      await this.env.BACKUPS.delete(old.key).catch(() => {});
      await reg.deleteR2Backup(old.id);
    }
  }

  /** Restore a full archive stream into the container. */
  private async restoreFromStream(stream: ReadableStream<Uint8Array>): Promise<void> {
    const ok = await this.ensureReady();
    if (!ok) throw new Error("سایت آماده نشد");
    await this.uploadTo("/tmp/woohost-restore.zip", stream);
    const res = await this.exec(["woohost-restore", "/tmp/woohost-restore.zip"]);
    await this.exec(["rm", "-f", "/tmp/woohost-restore.zip"]).catch(() => {});
    if (!res.stdout.includes("RESTORE OK")) {
      throw new Error("بازیابی ناموفق بود: " + (res.stdout || res.stderr));
    }
  }

  // -------------------------------------------------------------------------
  // HTTP entrypoint — public store traffic + internal panel operations
  // -------------------------------------------------------------------------
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (!this.freeMode && !this.c) {
      return new Response("Container binding is not configured for WooSite", { status: 500 });
    }

    if (url.pathname.startsWith("/__woohost/")) {
      return this.handleInternal(request, url);
    }

    await this.touchActivity();
    const ready = await this.ensureReady();
    if (!ready) {
      return new Response(BOOT_PAGE, {
        status: 503,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    const prefix = url.searchParams.get("__prefix") ?? "";
    const target = new URL(url.toString());
    target.protocol = "http:";
    target.host = "container";
    target.pathname = prefix && target.pathname.startsWith(prefix)
      ? target.pathname.slice(prefix.length) || "/"
      : target.pathname;
    target.searchParams.delete("__prefix");

    const fwd = new Request(target.toString(), request);
    fwd.headers.delete("host");
    fwd.headers.set("X-Forwarded-Proto", "https");
    const publicHost = request.headers.get("X-Public-Host") ?? url.host;
    fwd.headers.set("X-Forwarded-Host", prefix ? `${publicHost}${prefix}` : publicHost);
    fwd.headers.set("X-Forwarded-For", request.headers.get("CF-Connecting-IP") ?? "127.0.0.1");
    return this.proxy(fwd);
  }

  private async handleInternal(request: Request, url: URL): Promise<Response> {
    const op = url.pathname.slice("/__woohost/".length);
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status, headers: { "content-type": "application/json; charset=utf-8" },
      });
    const bodyJson = <T extends object = Record<string, unknown>>() =>
      request.json<T>().catch((): T => ({} as T));

    try {
      // ---------------------- status --------------------------------------
      if (op === "status") {
        const running = this.freeMode ? await this.waitForHealth(8_000) : this.c.running;
        if (running) this.startedAt ??= Date.now();
        let php = "", wp = "", wc = "", dbSize = 0, disk = 0, maintenance = false;
        if (running && (await this.waitForHealth(8_000))) {
          const info = await this.exec([
            "php", "-r",
            `require '/var/www/html/wp-load.php';
             echo json_encode(['wp'=>get_bloginfo('version'),'wc'=>defined('WC_VERSION')?WC_VERSION:'inactive',
             'title'=>get_option('blogname')]);`,
          ]);
          try {
            const parsed = JSON.parse(info.stdout.trim().split("\n").pop() || "{}");
            wp = parsed.wp ?? ""; wc = parsed.wc ?? "";
          } catch { /* ignore */ }
          const stat = await this.exec([
            "php", "-r",
            `$db='/var/www/html/wp-content/database/.ht.sqlite';
             $d=file_exists($db)?filesize($db):0;
             $it=new RecursiveIteratorIterator(new RecursiveDirectoryIterator('/var/www/html', FilesystemIterator::SKIP_DOTS));
             $t=0; foreach($it as $f){ if($f->isFile()) $t+=$f->getSize(); }
             echo json_encode(['db'=>$d,'disk'=>$t,'maint'=>file_exists('/var/www/html/.woohost-maintenance')]);`,
          ]);
          try {
            const p = JSON.parse(stat.stdout.trim().split("\n").pop() || "{}");
            dbSize = p.db ?? 0; disk = p.disk ?? 0; maintenance = !!p.maint;
          } catch { /* ignore */ }
          php = (await this.exec(["php", "-r", "echo PHP_VERSION;"])).stdout.trim();
        }
        const rec = await this.meta();
        return json({
          siteId: this.siteId, running, ready: running,
          activeSnapshot: (await this.ctx.storage.get<string>("activeSnapshot")) ?? null,
          php, wp, wc, dbSize, disk, maintenance,
          phpVersion: rec?.phpVersion ?? "php83",
          instanceType: rec?.instanceType ?? "standard-1",
          startedAt: this.startedAt,
        });
      }

      // ---------------------- lifecycle -----------------------------------
      if (op === "start") {
        const ready = await this.ensureReady();
        return json({ ok: ready, ready }, ready ? 200 : 503);
      }

      if (op === "stop") {
        if (this.freeMode) {
          return json({ ok: true, note: "در حالت رایگان origin همیشه روشن است؛ بکاپ کامل در R2 ساخته شد.",
            snapshot: await this.backupToR2("Manual") });
        }
        const snap = await this.snapshotAndSleep();
        if (this.c.running) await this.c.destroy("panel-stop");
        await this.ctx.storage.deleteAlarm();
        return json({ ok: true, snapshot: snap });
      }

      if (op === "snapshot") {
        const b = await bodyJson<{ name?: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        const snap = await this.snapshotContainer(b.name || `manual-${Date.now()}`);
        await this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main")).addSnapshot({
          id: crypto.randomUUID(), siteId: this.siteId,
          name: b.name || "بکاپ اسنپ‌شات دستی", snapshotId: snap.id,
          size: snap.size, createdAt: Date.now(),
        });
        return json({ ok: true, ...snap });
      }

      if (op === "restore") {
        const b = await bodyJson<{ snapshotId: string }>();
        if (!b.snapshotId) return json({ error: "snapshotId لازم است" }, 400);
        if (this.freeMode) {
          const obj = await this.env.BACKUPS.get(b.snapshotId);
          if (!obj?.body) return json({ error: "بکاپ در R2 پیدا نشد" }, 404);
          await this.restoreFromStream(obj.body);
          return json({ ok: true });
        }
        if (this.c.running) await this.c.destroy("panel-restore");
        await this.ctx.storage.put("activeSnapshot", b.snapshotId);
        const ready = await this.ensureReady();
        return json({ ok: ready });
      }

      if (op === "switch-php") {
        if (this.freeMode) {
          return json({ error: "تغییر نسخه PHP در حالت رایگان ممکن نیست؛ نسخه PHP توسط ایمیج origin تعیین می‌شود" }, 400);
        }
        const b = await bodyJson<{ phpVersion: string }>();
        const allowed = ["php82", "php83", "php84"];
        if (!allowed.includes(b.phpVersion)) return json({ error: "نسخه PHP نامعتبر" }, 400);
        const reg = this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main"));
        await this.backupToR2("PHP change");
        if (this.c.running) await this.c.destroy("php-switch");
        await this.ctx.storage.put("activeSnapshot", null);
        await reg.updateSite(this.siteId, { snapshotId: null, phpVersion: b.phpVersion as SiteRecord["phpVersion"] });
        const ready = await this.ensureReady();
        return json({ ok: ready, note: "پیش از تغییر نسخه، بکاپ کامل در R2 ذخیره شد." });
      }

      if (op === "backup-r2") {
        const b = await bodyJson<{ kind?: "Scheduled" | "Manual" }>();
        const res = await this.backupToR2(b.kind === "Scheduled" ? "Scheduled" : "Manual");
        return json({ ok: true, ...res });
      }

      if (op === "restore-r2") {
        const b = await bodyJson<{ key: string }>();
        if (!b.key || !b.key.startsWith(`sites/${this.siteId}/`)) {
          return json({ error: "کلید بکاپ نامعتبر" }, 400);
        }
        const obj = await this.env.BACKUPS.get(b.key);
        if (!obj || !obj.body) return json({ error: "فایل بکاپ در R2 پیدا نشد" }, 404);
        await this.restoreFromStream(obj.body);
        await this.snapshotContainer(`r2-restore-${Date.now()}`);
        await this.touchActivity();
        return json({ ok: true });
      }

      if (op === "download-r2") {
        const key = url.searchParams.get("key") || "";
        if (!key.startsWith(`sites/${this.siteId}/`)) return json({ error: "کلید نامعتبر" }, 400);
        const obj = await this.env.BACKUPS.get(key);
        if (!obj || !obj.body) return json({ error: "پیدا نشد" }, 404);
        const headers = new Headers({ "content-type": "application/zip" });
        if (obj.httpMetadata?.contentType) headers.set("content-type", obj.httpMetadata.contentType);
        headers.set("content-disposition", `attachment; filename="${this.siteId}-backup.zip"`);
        return new Response(obj.body, { headers });
      }

      if (op === "export") {
        const { stream, cleanup } = await this.makeFullArchive();
        const resp = new Response(stream, {
          headers: {
            "content-type": "application/zip",
            "content-disposition": `attachment; filename="${this.siteId}-backup.zip"`,
          },
        });
        // Cleanup temp file once the stream is consumed.
        const origTee = resp.body;
        if (origTee) {
          const [a, b] = origTee.tee();
          void (async () => { try { for await (const _ of b) { /* drain */ } } finally { await cleanup(); } })();
          return new Response(a, { headers: resp.headers });
        }
        await cleanup();
        return resp;
      }

      if (op === "import-archive") {
        const b = await bodyJson<{ zipBase64: string }>();
        if (!b.zipBase64) return json({ error: "فایل ارسال نشد" }, 400);
        if (Math.floor(b.zipBase64.length * 0.75) > MAX_UPLOAD_BYTES) {
          return json({ error: "حجم آرشیو باید کمتر از ۴۵ مگابایت باشد" }, 413);
        }
        await this.restoreFromStream(base64Stream(b.zipBase64));
        await this.snapshotContainer(`import-${Date.now()}`);
        return json({ ok: true });
      }

      // ---------------------- WP-CLI / shell ------------------------------
      if (op === "command") {
        const b = await bodyJson<{ wp?: string[]; cmd?: string[] }>();
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        const cmd = b.cmd ? b.cmd : ["wp", ...(b.wp ?? ["--info"]), "--allow-root"];
        const res = await this.exec(cmd);
        await this.touchActivity();
        return json(res);
      }

      if (op === "cron") {
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec(["wp", "cron", "event", "run", "--due-now", "--allow-root"]);
        return json({ ok: res.exitCode === 0, output: res.stdout + res.stderr });
      }

      // ---------------------- file manager --------------------------------
      if (op === "files") {
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        const rel = url.searchParams.get("path") || (await bodyJson<{ path?: string }>()).path || "";
        const abs = this.safePath(rel);
        const res = await this.exec([
          "php", "-r",
          `define('ROOT','/var/www/html');
           $p = realpath($argv[1]);
           if (!$p || (strpos($p, ROOT) !== 0 && $p !== ROOT)) { echo json_encode(['error'=>'outside root']); exit(1); }
           $out = [];
           foreach (scandir($p) as $f) {
             if ($f === '.' || $f === '..') continue;
             $full = $p . '/' . $f;
             $out[] = ['name'=>$f, 'type'=>is_dir($full)?'dir':'file', 'size'=>is_dir($full)?0:filesize($full),
                       'mtime'=>filemtime($full), 'perm'=>substr(sprintf('%o', fileperms($full)), -4)];
           }
           echo json_encode(['path'=>$argv[1], 'entries'=>$out]);`,
          abs,
        ]);
        return json(res.exitCode === 0 ? JSON.parse(res.stdout.trim()) : { error: res.stdout }, res.exitCode === 0 ? 200 : 400);
      }

      if (op === "mkdir") {
        const b = await bodyJson<{ path: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec(["mkdir", "-p", this.safePath(b.path || "")]);
        return json({ ok: res.exitCode === 0, output: res.stdout }, res.exitCode === 0 ? 200 : 400);
      }

      if (op === "rename") {
        const b = await bodyJson<{ from: string; to: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec(["mv", this.safePath(b.from || ""), this.safePath(b.to || "")]);
        return json({ ok: res.exitCode === 0, output: res.stdout }, res.exitCode === 0 ? 200 : 400);
      }

      if (op === "chmod") {
        const b = await bodyJson<{ path: string; mode: string }>();
        if (!/^[0-7]{3,4}$/.test(b.mode || "")) return json({ error: "مجوز نامعتبر (مثلاً 644)" }, 400);
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec(["chmod", "-R", b.mode, this.safePath(b.path || "")]);
        return json({ ok: res.exitCode === 0, output: res.stdout }, res.exitCode === 0 ? 200 : 400);
      }

      if (op === "file" && request.method === "GET") {
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        const rel = url.searchParams.get("path") || "";
        const download = url.searchParams.get("download") === "1";
        const abs = this.safePath(rel);
        const res = await this.exec([
          "php", "-r",
          `$p = realpath($argv[1]);
           if (!$p || strpos($p, '/var/www/html') !== 0 || !is_file($p)) { exit(1); }
           if (filesize($p) > 512000) { echo '__TOO_LARGE__'; exit(0); }
           echo file_get_contents($p);`,
          abs,
        ]);
        if (download) {
          return new Response(res.stdout, {
            headers: { "content-type": "application/octet-stream",
              "content-disposition": `attachment; filename="${rel.split("/").pop()}"` },
          });
        }
        return json({ content: res.stdout });
      }

      if (op === "file" && (request.method === "POST" || request.method === "PUT")) {
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        const b = await bodyJson<{ path: string; contentBase64?: string; remove?: boolean }>();
        const abs = this.safePath(b.path || "");
        if (b.remove) {
          const res = await this.exec(["rm", "-rf", abs]);
          return json({ ok: res.exitCode === 0, output: res.stdout }, res.exitCode === 0 ? 200 : 400);
        }
        if (typeof b.contentBase64 !== "string") {
          // Panel reads files via POST {path} (no content) — treat as read.
          const res = await this.exec([
            "php", "-r",
            `$p = realpath($argv[1]);
             if (!$p || strpos($p, '/var/www/html') !== 0 || !is_file($p)) { exit(1); }
             if (filesize($p) > 512000) { echo '__TOO_LARGE__'; exit(0); }
             echo file_get_contents($p);`,
            abs,
          ]);
          return json({ content: res.stdout });
        }
        const res = await this.exec([
          "php", "-r",
          `$p = $argv[1]; $dir = dirname($p);
           if (!is_dir($dir)) mkdir($dir, 0755, true);
           $data = base64_decode(stream_get_contents(STDIN), true);
           if ($data === false) { echo 'bad base64'; exit(1); }
           if (file_put_contents($p, $data) === false) { echo 'write failed'; exit(1); }
           echo 'ok';`,
          abs,
        ], { stdin: b.contentBase64 ?? "" });
        return json({ ok: res.exitCode === 0, output: res.stdout }, res.exitCode === 0 ? 200 : 400);
      }

      if (op === "file" && request.method === "DELETE") {
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        const res = await this.exec(["rm", "-rf", this.safePath(url.searchParams.get("path") || "")]);
        return json({ ok: res.exitCode === 0 });
      }

      if (op === "deploy") {
        const b = await bodyJson<{ zipBase64: string }>();
        if (!b.zipBase64) return json({ error: "فایل ارسال نشد" }, 400);
        if (Math.floor(b.zipBase64.length * 0.75) > MAX_UPLOAD_BYTES) {
          return json({ error: "حجم ZIP باید کمتر از ۴۵ مگابایت باشد" }, 413);
        }
        // Safety net: off-site backup before replacing source code.
        await this.backupToR2("Pre-deploy").catch(() => {});
        if (!(await this.ensureReady())) return json({ error: "سایت هنوز آماده نشده است" }, 503);
        await this.uploadTo("/tmp/woohost-upload.zip", base64Stream(b.zipBase64));
        const res = await this.exec(["woohost-deploy", "/tmp/woohost-upload.zip"]);
        await this.exec(["rm", "-f", "/tmp/woohost-upload.zip"]).catch(() => {});
        await this.touchActivity();
        return json({ ok: res.exitCode === 0, output: res.stdout + res.stderr }, res.exitCode === 0 ? 200 : 400);
      }

      // ---------------------- database explorer ---------------------------
      if (op === "db-tables") {
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec([
          "php", "-r",
          `$db = new SQLite3('/var/www/html/wp-content/database/.ht.sqlite');
           $rows = $db->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
           $out = [];
           while ($r = $rows->fetchArray(SQLITE3_ASSOC)) {
             $n = $db->querySingle('SELECT COUNT(*) FROM "' . str_replace('"','""',$r['name']) . '"');
             $out[] = ['name'=>$r['name'], 'rows'=>(int)$n];
           }
           echo json_encode($out);`,
        ]);
        return json({ tables: res.exitCode === 0 ? JSON.parse(res.stdout.trim()) : [], error: res.stdout });
      }

      if (op === "db-query") {
        const b = await bodyJson<{ sql: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec([
          "php", "-r",
          `$db = new SQLite3('/var/www/html/wp-content/database/.ht.sqlite');
           $db->busyTimeout(5000);
           $sql = stream_get_contents(STDIN);
           $r = $db->query($sql);
           if (!$r) { echo json_encode(['error'=>$db->lastErrorMsg()]); exit(0); }
           $cols = []; $rows = [];
           for ($i=0; $i<$r->numColumns(); $i++) $cols[] = $r->columnName($i);
           while ($row = $r->fetchArray(SQLITE3_ASSOC)) $rows[] = $row;
           echo json_encode(['columns'=>$cols,'rows'=>array_slice($rows,0,200),'count'=>count($rows)]);`,
        ], { stdin: b.sql ?? "SELECT 1;" });
        try { return json(JSON.parse(res.stdout.trim())); }
        catch { return json({ error: res.stdout + res.stderr }, 400); }
      }

      if (op === "db-export") {
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec([
          "php", "-r",
          `echo shell_exec('sqlite3 /var/www/html/wp-content/database/.ht.sqlite .dump');`,
        ]);
        return new Response(res.stdout, {
          headers: {
            "content-type": "application/sql; charset=utf-8",
            "content-disposition": `attachment; filename="${this.siteId}-database.sql"`,
          },
        });
      }

      if (op === "db-import") {
        const b = await bodyJson<{ sql: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        await this.backupToR2("Pre-restore").catch(() => {});
        const res = await this.exec([
          "php", "-r",
          `$db = new SQLite3('/var/www/html/wp-content/database/.ht.sqlite');
           $db->busyTimeout(5000);
           $sql = stream_get_contents(STDIN);
           if ($db->exec($sql) === false) { echo $db->lastErrorMsg(); exit(1); }
           echo 'ok';`,
        ], { stdin: b.sql ?? "" });
        return json({ ok: res.exitCode === 0, output: res.stdout }, res.exitCode === 0 ? 200 : 400);
      }

      /** One-click MySQL dump -> SQLite conversion + import (WordPress/WooCommerce). */
      if (op === "db-import-mysql") {
        const b = await bodyJson<{ sql: string; siteUrl?: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        await this.backupToR2("Pre-restore").catch(() => {});
        await this.exec([
          "php", "-r",
          `file_put_contents('/tmp/woohost-mysql.sql', stream_get_contents(STDIN));`,
        ], { stdin: b.sql ?? "" });
        const conv = await this.exec([
          "php", "/usr/local/bin/woohost-mysql2sqlite",
          "/tmp/woohost-mysql.sql", "/tmp/woohost-sqlite.sql",
          ...(b.siteUrl ? [`--site-url=${b.siteUrl}`] : []),
        ]);
        const convOut = conv.stdout + conv.stderr;
        if (conv.exitCode !== 0 || !convOut.includes("Converted:")) {
          return json({ ok: false, output: convOut }, 400);
        }
        const imp = await this.exec([
          "bash", "-lc",
          `sqlite3 /var/www/html/wp-content/database/.ht.sqlite < /tmp/woohost-sqlite.sql && echo ok`,
        ]);
        await this.exec(["rm", "-f", "/tmp/woohost-mysql.sql", "/tmp/woohost-sqlite.sql"]).catch(() => {});
        if (!imp.stdout.includes("ok")) return json({ ok: false, output: imp.stdout + imp.stderr }, 400);
        await this.exec(["wp", "core", "update-db", "--allow-root"]).catch(() => {});
        await this.exec(["wp", "rewrite", "flush", "--hard", "--allow-root"]).catch(() => {});
        await this.snapshotContainer(`mysql-import-${Date.now()}`).catch(() => {});
        return json({ ok: true, output: convOut });
      }

      /** Safe domain replacement inside serialized WordPress data (WP-CLI). */
      if (op === "search-replace") {
        const b = await bodyJson<{ from: string; to: string }>();
        if (!b.from || !b.to) return json({ error: "دامنه مبدأ و مقصد لازم است" }, 400);
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const q = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";
        const res = await this.exec([
          "bash", "-lc",
          `cd ${ROOT} && wp search-replace ${q(b.from)} ${q(b.to)} --all-tables --precise --allow-root`,
        ]);
        await this.exec(["wp", "rewrite", "flush", "--hard", "--allow-root"]).catch(() => {});
        return json({ ok: res.exitCode === 0, output: res.stdout + res.stderr }, res.exitCode === 0 ? 200 : 400);
      }

      // ---------------------- logs / SMTP / maintenance -------------------
      if (op === "logs") {
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec([
          "bash", "-lc",
          `for f in /var/log/woohost/php-error.log /var/log/woohost/nginx-error.log /var/log/woohost/nginx-access.log; do
             echo "=== $f ==="; tail -n 60 "$f" 2>/dev/null || true; done`,
        ]);
        return json({ output: res.stdout });
      }

      if (op === "smtp-test") {
        const b = await bodyJson<{ to: string }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        const res = await this.exec([
          "wp", "eval",
          `wp_mail('${(b.to || "").replace(/['"\\]/g, "")}', 'WooHost SMTP Test', 'This is a test email from WooHost hosting.');`,
          "--allow-root",
        ]);
        return json({ ok: res.exitCode === 0, output: res.stdout + res.stderr });
      }

      if (op === "maintenance") {
        const b = await bodyJson<{ enabled: boolean }>();
        if (!(await this.ensureReady())) return json({ error: "سایت آماده نشد" }, 503);
        await this.exec(b.enabled ? ["touch", `${ROOT}/.woohost-maintenance`]
                                  : ["rm", "-f", `${ROOT}/.woohost-maintenance`]);
        await this.env.REGISTRY.get(this.env.REGISTRY.idFromName("main"))
          .updateSite(this.siteId, { maintenance: !!b.enabled });
        return json({ ok: true });
      }

      return json({ error: "عملیات ناشناخته" }, 404);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  }
}

type R2BackupResult = { id: string; key: string; size: number };

/** Decode a base64 string into a chunked stream to avoid huge in-memory copies. */
function base64Stream(b64: string): ReadableStream<Uint8Array> {
  const CHUNK = 3 * 1024 * 1024; // must be a multiple of 4
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= b64.length) { controller.close(); return; }
      const slice = b64.slice(offset, offset + CHUNK);
      offset += slice.length;
      const bin = atob(slice);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      controller.enqueue(bytes);
    },
  });
}

const BOOT_PAGE = `<!doctype html>
<html lang="fa" dir="rtl"><meta charset="utf-8"><title>در حال راه‌اندازی فروشگاه…</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;height:100vh;margin:0}
.box{text-align:center;padding:2rem}h1{font-size:1.2rem}.spin{width:36px;height:36px;border:3px solid #334155;border-top-color:#38bdf8;border-radius:50%;margin:0 auto 1rem;animation:s 1s linear infinite}@keyframes s{to{transform:rotate(360deg)}}</style>
<div class="box"><div class="spin"></div><h1>فروشگاه در حال راه‌اندازی است…</h1><p>اولین بوت یا بازیابی از بکاپ ممکن است ۱ تا ۲ دقیقه طول بکشد.</p></div>
<script>setTimeout(()=>location.reload(),5000)</script></html>`;
