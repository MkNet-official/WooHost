import type { Env, InstanceType, PhpVersion, SiteRecord, SmtpConfig } from "./types";

const COOKIE = "woohost_session";
const SITE_ID_RE = /^[a-z0-9][a-z0-9-]{1,38}$/;
const INSTANCES: InstanceType[] = ["lite", "basic", "standard-1", "standard-2", "standard-3", "standard-4"];
const PHP_VERSIONS: PhpVersion[] = ["php82", "php83", "php84"];

export function securityHeaders(extra: Record<string, string> = {}): HeadersInit {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    ...extra,
  };
}

export async function sessionValue(token: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`woohost-v2:${token}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function getCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export async function isAuthed(req: Request, env: Env): Promise<boolean> {
  const token = env.PANEL_TOKEN;
  if (!token) return false;
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return safeEqual(auth.slice(7), token);
  const cookie = getCookie(req, COOKIE);
  return !!cookie && safeEqual(cookie, await sessionValue(token));
}

export async function handleLogin(req: Request, env: Env): Promise<Response> {
  const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
  const guard = env.LOGIN_GUARD.get(env.LOGIN_GUARD.idFromName("global"));

  if (req.method === "POST") {
    const check = await guard.check(ip);
    if (!check.allowed) {
      return new Response(
        LOGIN_PAGE.replace("__ERR__", `تلاش‌های زیاد؛ لطفاً ${check.retryAfterSec} ثانیه صبر کنید`),
        { status: 429, headers: securityHeaders({ "content-type": "text/html; charset=utf-8", "retry-after": String(check.retryAfterSec) }) },
      );
    }
    const form = await req.formData();
    const pass = String(form.get("password") ?? "");
    if (safeEqual(pass, env.PANEL_TOKEN)) {
      await guard.clear(ip);
      // Embedded previews (e.g. Arena live preview iframe on *.e2b.app) are
      // cross-site contexts: Lax cookies are not stored/sent there, which
      // loops the user back to login. In that case bootstrap via ?token=
      // (the panel JS then sends it as a Bearer header); otherwise cookie.
      const host = new URL(req.url).hostname;
      const embedded = host.endsWith(".e2b.app")
        || req.headers.get("sec-fetch-dest") === "iframe";
      const location = embedded ? `/?token=${encodeURIComponent(env.PANEL_TOKEN)}` : "/";
      return new Response(null, {
        status: 302,
        headers: securityHeaders({
          location,
          "set-cookie": `${COOKIE}=${await sessionValue(env.PANEL_TOKEN)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=2592000`,
        }),
      });
    }
    await guard.fail(ip);
    return new Response(LOGIN_PAGE.replace("__ERR__", "رمز عبور اشتباه است"), {
      status: 401, headers: securityHeaders({ "content-type": "text/html; charset=utf-8" }),
    });
  }
  return new Response(LOGIN_PAGE.replace("__ERR__", ""), {
    headers: securityHeaders({ "content-type": "text/html; charset=utf-8" }),
  });
}

export function handleLogout(): Response {
  return new Response(null, {
    status: 302,
    headers: securityHeaders({ location: "/panel/login", "set-cookie": `${COOKIE}=; Max-Age=0; Path=/` }),
  });
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: securityHeaders({ "content-type": "application/json; charset=utf-8" }),
  });
}

function reg(env: Env) { return env.REGISTRY.get(env.REGISTRY.idFromName("main")); }
function siteStub(env: Env, siteId: string) { return env.SITE.get(env.SITE.idFromName(siteId)); }
function clientIp(req: Request) { return req.headers.get("CF-Connecting-IP") ?? "unknown"; }

export async function handleApi(
  req: Request, env: Env, ctx: ExecutionContext, path: string,
): Promise<Response> {
  const url = new URL(req.url);
  const parts = path.split("/").filter(Boolean);
  const ip = clientIp(req);
  const R = reg(env);

  try {
    // ---- /api/overview ----------------------------------------------------
    if (parts[0] === "overview" && parts.length === 1) {
      const sites = await R.listSites();
      const backupCount = env.BACKUPS
        ? await env.BACKUPS.list({ prefix: "sites/", limit: 1000 }).then((o) => o.objects.length)
        : 0;
      return json({
        sites: sites.length,
        maxSites: Number(env.MAX_SITES) || 20,
        backups: backupCount,
        rootDomain: env.ROOT_DOMAIN || "",
        workerHost: url.host,
        audit: await R.audit(5),
      });
    }

    // ---- /api/audit -------------------------------------------------------
    if (parts[0] === "audit" && parts.length === 1) {
      return json({ entries: await R.audit(150) });
    }

    // ---- /api/setup -------------------------------------------------------
    if (parts[0] === "setup" && parts.length === 1) {
      return json({
        mode: env.ORIGIN_URL ? "free" : "containers",
        originConfigured: !!env.ORIGIN_URL,
        rootDomain: env.ROOT_DOMAIN || "",
        workerHost: url.host,
        cronEnabled: true,
        r2Bucket: "woohost-backups",
      });
    }

    // ---- /api/sites -------------------------------------------------------
    if (parts[0] === "sites" && parts.length === 1) {
      if (req.method === "GET") return json({ sites: await R.listSites() });
      if (req.method === "POST") {
        const max = Number(env.MAX_SITES) || 20;
        if ((await R.listSites()).length >= max) {
          return json({ error: `حداکثر ${max} سایت مجاز است` }, 403);
        }
        const body = await req.json<{
          id?: string; name?: string; instanceType?: string; phpVersion?: string;
          adminUser?: string; adminPass?: string;
        }>();
        const id = (body.id ?? "").trim().toLowerCase();
        const name = (body.name ?? "").trim();
        if (!SITE_ID_RE.test(id)) {
          return json({ error: "شناسه فقط حروف کوچک، اعداد و خط تیره (۲ تا ۴۰ کاراکتر)" }, 400);
        }
        if (!name) return json({ error: "نام سایت را وارد کنید" }, 400);
        if (await R.getSite(id)) return json({ error: "سایتی با این شناسه وجود دارد" }, 409);

        const adminPass = body.adminPass || crypto.randomUUID().slice(0, 16);
        const instanceType = INSTANCES.includes(body.instanceType as InstanceType)
          ? body.instanceType as InstanceType : (env.INSTANCE_TYPE as InstanceType) || "standard-1";
        const phpVersion = PHP_VERSIONS.includes(body.phpVersion as PhpVersion)
          ? body.phpVersion as PhpVersion : "php83";

        const record: SiteRecord = await R.createSite({
          id, name, instanceType, phpVersion, adminUser: body.adminUser || "admin", adminPass,
        });
        await R.log(ip, "site.create", id, `${name} · ${phpVersion}`);
        ctx.waitUntil(siteStub(env, id).fetch("http://site/__woohost/start", { method: "POST" }).catch(() => {}));
        return json({ ok: true, site: record }, 201);
      }
    }

    // ---- /api/sites/:id ---------------------------------------------------
    if (parts[0] === "sites" && parts.length >= 2) {
      const id = parts[1];
      const site = await R.getSite(id);
      if (!site) return json({ error: "سایت پیدا نشد" }, 404);
      const stub = siteStub(env, id);

      if (parts.length === 2) {
        if (req.method === "DELETE") {
          const backups = await R.listR2Backups(id);
          for (const b of backups) await env.BACKUPS.delete(b.key).catch(() => {});
          await stub.fetch("http://site/__woohost/stop", { method: "POST" }).catch(() => {});
          await R.deleteSite(id);
          await R.log(ip, "site.delete", id, site.name);
          return json({ ok: true });
        }
        if (req.method === "PUT") {
          const b = await req.json<{
            name?: string; instanceType?: string; phpVersion?: string; adminPass?: string; domains?: string[];
            subdomains?: string[]; autoBackup?: boolean; maintenance?: boolean; smtp?: SmtpConfig;
          }>();
          const patch: Partial<SiteRecord> = {};
          if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.trim();
          if (INSTANCES.includes(b.instanceType as InstanceType)) patch.instanceType = b.instanceType as InstanceType;
          if (PHP_VERSIONS.includes(b.phpVersion as PhpVersion)) patch.phpVersion = b.phpVersion as PhpVersion;
          if (typeof b.adminPass === "string" && b.adminPass.length >= 8) patch.adminPass = b.adminPass;
          if (Array.isArray(b.domains)) {
            patch.domains = [...new Set(b.domains.map((d) => d.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean))];
          }
          if (Array.isArray(b.subdomains)) {
            patch.subdomains = [...new Set(b.subdomains.map((s) => s.trim().toLowerCase().replace(/\.$/, "")).filter((s) => SITE_ID_RE.test(s)))];
          }
          if (typeof b.autoBackup === "boolean") patch.autoBackup = b.autoBackup;
          if (typeof b.maintenance === "boolean") patch.maintenance = b.maintenance;
          if (b.smtp && typeof b.smtp === "object") patch.smtp = b.smtp;

          await R.updateSite(id, patch);
          // Apply SMTP / maintenance immediately when container is running.
          if (b.smtp || typeof b.maintenance === "boolean") {
            ctx.waitUntil(stub.fetch("http://site/__woohost/status").catch(() => {}));
          }
          await R.log(ip, "site.update", id, Object.keys(patch).join(", "));
          return json({ ok: true, site: await R.getSite(id) });
        }
      }

      if (parts.length === 3 && parts[2] === "status") {
        const upstream = await stub.fetch("http://site/__woohost/status");
        return json(await upstream.json(), upstream.status);
      }

      if (parts.length === 3 && parts[2] === "snapshots") {
        return json({ snapshots: await R.listSnapshots(id) });
      }

      if (parts.length === 3 && parts[2] === "backups") {
        return json({ backups: await R.listR2Backups(id) });
      }

      if (parts.length === 4 && parts[2] === "backups" && req.method === "DELETE") {
        const rec = (await R.listR2Backups(id)).find((b) => b.id === parts[3]);
        if (!rec) return json({ error: "بکاپ پیدا نشد" }, 404);
        await env.BACKUPS.delete(rec.key).catch(() => {});
        await R.deleteR2Backup(rec.id);
        await R.log(ip, "backup.delete", id, rec.key);
        return json({ ok: true });
      }

      if (parts.length === 3 && parts[2] === "action") {
        const allowed = [
          "start", "stop", "snapshot", "restore", "switch-php", "command", "cron",
          "files", "mkdir", "rename", "chmod", "file", "deploy", "export",
          "import-archive", "backup-r2", "restore-r2", "download-r2",
          "db-tables", "db-query", "db-export", "db-import", "db-import-mysql", "search-replace",
          "logs", "smtp-test", "maintenance",
        ];
        let body: { action: string; [k: string]: unknown };
        if (req.method === "GET" && (url.searchParams.get("action") === "export" || url.searchParams.get("action") === "download-r2" || url.searchParams.get("action") === "db-export" || url.searchParams.get("action") === "file")) {
          body = { action: url.searchParams.get("action")! };
        } else if (req.method === "POST") {
          body = await req.json();
        } else {
          return json({ error: "POST لازم است" }, 405);
        }
        if (!allowed.includes(body.action)) return json({ error: "عملیات نامعتبر" }, 400);

        const init: RequestInit = { method: req.method === "GET" && body.action === "file" ? "GET" : "POST" };
        if (init.method === "POST" && body.action !== "start" && body.action !== "stop" && body.action !== "export" &&
            body.action !== "download-r2" && body.action !== "db-export") {
          const { action: _a, ...payload } = body;
          (init as { body?: string }).body = JSON.stringify(payload);
          init.headers = { "content-type": "application/json" };
        }
        const upstream = await stub.fetch(`http://site/__woohost/${body.action}${url.search}`, init);
        if (["deploy", "import-archive", "restore-r2", "restore", "backup-r2", "switch-php", "snapshot", "stop", "maintenance"].includes(body.action)) {
          await R.log(ip, `site.${body.action}`, id, "");
        }
        return new Response(upstream.body, {
          status: upstream.status, headers: upstream.headers,
        });
      }
    }

    return json({ error: "مسیر پیدا نشد" }, 404);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

const LOGIN_PAGE = `<!doctype html>
<html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ورود به WooHost cPanel</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;
background:radial-gradient(circle at 20% 20%,#1e293b,#020617 70%);color:#e2e8f0;font-family:system-ui,'Segoe UI',sans-serif}
.card{width:min(390px,92vw);background:#0f172acc;border:1px solid #334155;border-radius:16px;padding:2rem;box-shadow:0 24px 60px #0008}
.logo{font-size:1.6rem;font-weight:800;margin-bottom:.25rem;background:linear-gradient(90deg,#38bdf8,#a78bfa);-webkit-background-clip:text;color:transparent}
p{color:#94a3b8;font-size:.88rem;margin-top:0}label{display:block;font-size:.85rem;margin:.9rem 0 .4rem}
input{width:100%;padding:.75rem 1rem;border-radius:10px;border:1px solid #334155;background:#020617;color:#f8fafc;font-size:1rem;outline:none}
input:focus{border-color:#38bdf8}button{margin-top:1.2rem;width:100%;padding:.8rem;border:0;border-radius:10px;background:#0284c7;color:white;font-weight:700;cursor:pointer;font-size:1rem}
button:hover{background:#0369a1}.err{color:#f87171;font-size:.84rem;min-height:1.2rem;margin-top:.6rem}
small{display:block;color:#64748b;font-size:.75rem;margin-top:1rem;text-align:center}
</style>
<div class="card"><div class="logo">WooHost ☁️ cPanel</div><p>پنل میزبانی ووکامرس روی Cloudflare Containers</p>
<form method="post"><label for="p">رمز عبور پنل</label><input id="p" name="password" type="password" autofocus required>
<div class="err">__ERR__</div><button type="submit">ورود به پنل</button></form>
<small>Powered by Cloudflare Workers · Containers · R2</small></div></html>`;
