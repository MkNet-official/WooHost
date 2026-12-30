import type { Env } from "./types";
import { handleApi, handleLogin, handleLogout, isAuthed, securityHeaders } from "./panel";
import { PANEL_HTML } from "./ui";

export { Registry } from "./registry";
export { WooSite } from "./site";
export { LoginGuard } from "./guard";

const CRON_WP = "*/5 * * * *";
const CRON_BACKUP = "0 3 * * *";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");

    // ---- Health ------------------------------------------------------------
    if (path === "/health") {
      return new Response(JSON.stringify({ ok: true, service: "woohost", time: Date.now() }), {
        headers: securityHeaders({ "content-type": "application/json" }),
      });
    }

    // ---- Panel auth & static UI --------------------------------------------
    if (path === "/panel/login") return handleLogin(request, env);
    if (path === "/panel/logout") return handleLogout();

    if (path.startsWith("/api/")) {
      if (!await isAuthed(request, env)) {
        return new Response(JSON.stringify({ error: "غیرمجاز — لطفاً دوباره وارد شوید" }), {
          status: 401, headers: securityHeaders({ "content-type": "application/json; charset=utf-8" }),
        });
      }
      return handleApi(request, env, ctx, path.slice(5));
    }

    // ---- Custom domains & wildcard subdomains (before panel root!) --------
    // A visitor opening https://shop.example.com/ must see the storefront,
    // not get redirected to the hosting panel login.
    if (!host.endsWith(".workers.dev") && host !== "localhost" && !host.startsWith("127.0.0.1")) {
      const R = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
      const byDomain = await R.getSiteByDomain(host);
      if (byDomain) {
        const fwd = new Request(url.toString(), request);
        fwd.headers.set("X-Public-Host", host);
        return env.SITE.get(env.SITE.idFromName(byDomain.id)).fetch(fwd);
      }

      // <label>.<ROOT_DOMAIN> -> subdomain mapping (cPanel-style).
      const rootDomain = (env.ROOT_DOMAIN || "").toLowerCase().replace(/\.$/, "");
      if (rootDomain && host.endsWith("." + rootDomain)) {
        const label = host.slice(0, -(rootDomain.length + 1));
        if (label && !label.includes(".")) {
          const bySub = await R.getSiteBySubdomain(label);
          if (bySub) {
            const fwd = new Request(url.toString(), request);
            fwd.headers.set("X-Public-Host", host);
            return env.SITE.get(env.SITE.idFromName(bySub.id)).fetch(fwd);
          }
        }
      }
    }

    // Root and /panel are the cPanel itself.
    if (path === "/" || path === "/panel" || path === "/panel/") {
      // Token bootstrap for embedded previews where cookies are blocked:
      // /?token=<PANEL_TOKEN> serves the panel once; the panel JS picks the
      // token up and sends it as Authorization: Bearer for API calls.
      const bootToken = url.searchParams.get("token");
      const tokenOk = !!bootToken && !!env.PANEL_TOKEN
        && bootToken.length === env.PANEL_TOKEN.length && bootToken === env.PANEL_TOKEN;
      if (!tokenOk && !await isAuthed(request, env)) {
        return Response.redirect(new URL("/panel/login", url).toString(), 302);
      }
      return new Response(PANEL_HTML, {
        headers: securityHeaders({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }),
      });
    }

    // ---- Preview / path-based routing: /s/<siteId>/... ---------------------
    const m = path.match(/^\/s\/([a-z0-9-]+)(\/.*)?$/);
    if (m) {
      const siteId = m[1];
      const prefix = `/s/${siteId}`;
      const R = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
      if (!await R.getSite(siteId)) return notFound("سایت پیدا نشد");
      const fwdUrl = new URL(url.toString());
      fwdUrl.searchParams.set("__prefix", prefix);
      const fwd = new Request(fwdUrl.toString(), request);
      fwd.headers.set("X-Public-Host", url.host);
      return env.SITE.get(env.SITE.idFromName(siteId)).fetch(fwd);
    }

    return notFound("مسیر پیدا نشد");
  },

  /** WP-Cron every 5 minutes + daily off-site backups to R2 at 03:00 UTC. */
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const R = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
    const sites = await R.listSites();

    if (event.cron === CRON_WP) {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const active = sites.filter((s) => (s.lastActiveAt ?? 0) > cutoff);
      await Promise.allSettled(active.map((s) =>
        env.SITE.get(env.SITE.idFromName(s.id))
          .fetch("http://site/__woohost/cron", { method: "POST" }),
      ));
      ctx.waitUntil(Promise.resolve());
      return;
    }

    if (event.cron === CRON_BACKUP) {
      const enabled = env.AUTO_BACKUP !== "false";
      const targets = enabled ? sites.filter((s) => s.autoBackup) : [];
      await Promise.allSettled(targets.map((s) =>
        env.SITE.get(env.SITE.idFromName(s.id))
          .fetch("http://site/__woohost/backup-r2", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "Scheduled" }),
          }),
      ));
      await R.log("system", "backup.scheduled", null, `${targets.length} sites`);
    }
  },
};

function notFound(message: string): Response {
  return new Response(`<!doctype html><meta charset="utf-8"><title>۴۰۴</title>
  <body style="font-family:system-ui;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;height:100vh;margin:0">
  <div style="text-align:center"><h1>۴۰۴</h1><p>${message}</p><a style="color:#38bdf8" href="/">بازگشت به پنل</a></div>`, {
    status: 404, headers: securityHeaders({ "content-type": "text/html; charset=utf-8" }),
  });
}
