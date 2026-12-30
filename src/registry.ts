import { DurableObject } from "cloudflare:workers";
import type {
  AuditRecord, Env, R2BackupRecord, SiteRecord, SmtpConfig, SnapshotRecord, SqlRow,
} from "./types";

export const EMPTY_SMTP: SmtpConfig = {
  enabled: false, host: "", port: 587, user: "", pass: "",
  secure: "tls", from: "", fromName: "",
};

/** Central SQLite-backed Durable Object: sites, domains, backups and audit log. */
export class Registry extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec<SqlRow>(`
        CREATE TABLE IF NOT EXISTS sites (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          instance_type TEXT NOT NULL DEFAULT 'standard-1',
          php_version TEXT NOT NULL DEFAULT 'php83',
          snapshot_id TEXT,
          snapshot_at INTEGER,
          last_active_at INTEGER,
          admin_user TEXT NOT NULL,
          admin_pass TEXT NOT NULL,
          domains TEXT NOT NULL DEFAULT '[]',
          subdomains TEXT NOT NULL DEFAULT '[]',
          auto_backup INTEGER NOT NULL DEFAULT 1,
          maintenance INTEGER NOT NULL DEFAULT 0,
          smtp TEXT NOT NULL DEFAULT '{}'
        );
        CREATE TABLE IF NOT EXISTS snapshots (
          id TEXT PRIMARY KEY,
          site_id TEXT NOT NULL,
          name TEXT NOT NULL,
          snapshot_id TEXT NOT NULL,
          size INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS r2_backups (
          id TEXT PRIMARY KEY,
          site_id TEXT NOT NULL,
          key TEXT NOT NULL,
          name TEXT NOT NULL,
          size INTEGER NOT NULL,
          created_at INTEGER NOT NULL,
          kind TEXT NOT NULL DEFAULT 'Manual'
        );
        CREATE TABLE IF NOT EXISTS audit_log (
          id TEXT PRIMARY KEY,
          ts INTEGER NOT NULL,
          ip TEXT NOT NULL,
          action TEXT NOT NULL,
          site_id TEXT,
          detail TEXT NOT NULL DEFAULT ''
        );
      `);

      // Idempotent schema migration for existing installs.
      const cols = Array.from(
        this.ctx.storage.sql.exec<SqlRow>("PRAGMA table_info(sites)"),
      ).map((r) => String((r as SqlRow).name));
      const additions: Record<string, string> = {
        php_version: "ALTER TABLE sites ADD COLUMN php_version TEXT NOT NULL DEFAULT 'php83'",
        domains: "ALTER TABLE sites ADD COLUMN domains TEXT NOT NULL DEFAULT '[]'",
        subdomains: "ALTER TABLE sites ADD COLUMN subdomains TEXT NOT NULL DEFAULT '[]'",
        auto_backup: "ALTER TABLE sites ADD COLUMN auto_backup INTEGER NOT NULL DEFAULT 1",
        maintenance: "ALTER TABLE sites ADD COLUMN maintenance INTEGER NOT NULL DEFAULT 0",
        smtp: "ALTER TABLE sites ADD COLUMN smtp TEXT NOT NULL DEFAULT '{}'",
      };
      for (const [name, sql] of Object.entries(additions)) {
        if (!cols.includes(name)) this.ctx.storage.sql.exec<SqlRow>(sql);
      }
    });
  }

  private parseArr(v: unknown): string[] {
    try { return JSON.parse(String(v ?? "[]")); } catch { return []; }
  }

  private siteFrom(row: SqlRow): SiteRecord {
    let smtp: SmtpConfig = { ...EMPTY_SMTP };
    try { smtp = { ...EMPTY_SMTP, ...JSON.parse(String(row.smtp ?? "{}")) }; } catch { /* ignore */ }
    return {
      id: String(row.id),
      name: String(row.name),
      createdAt: Number(row.created_at),
      instanceType: String(row.instance_type) as SiteRecord["instanceType"],
      phpVersion: String(row.php_version || "php83") as SiteRecord["phpVersion"],
      snapshotId: row.snapshot_id == null ? null : String(row.snapshot_id),
      snapshotAt: row.snapshot_at == null ? null : Number(row.snapshot_at),
      lastActiveAt: row.last_active_at == null ? null : Number(row.last_active_at),
      adminUser: String(row.admin_user),
      adminPass: String(row.admin_pass),
      domains: this.parseArr(row.domains),
      subdomains: this.parseArr(row.subdomains),
      autoBackup: Number(row.auto_backup ?? 1) === 1,
      maintenance: Number(row.maintenance ?? 0) === 1,
      smtp,
    };
  }

  listSites(): SiteRecord[] {
    return Array.from(
      this.ctx.storage.sql.exec<SqlRow>("SELECT * FROM sites ORDER BY created_at DESC"),
    ).map((r) => this.siteFrom(r as SqlRow));
  }

  getSite(id: string): SiteRecord | null {
    const row = this.ctx.storage.sql.exec<SqlRow>("SELECT * FROM sites WHERE id = ?", id).toArray()[0];
    return row ? this.siteFrom(row as SqlRow) : null;
  }

  getSiteByDomain(host: string): SiteRecord | null {
    const h = host.toLowerCase().replace(/\.$/, "");
    for (const r of this.ctx.storage.sql.exec<SqlRow>("SELECT * FROM sites")) {
      const site = this.siteFrom(r as SqlRow);
      if (site.domains.some((d) => d.toLowerCase().replace(/\.$/, "") === h)) return site;
    }
    return null;
  }

  getSiteBySubdomain(label: string): SiteRecord | null {
    const l = label.toLowerCase();
    for (const r of this.ctx.storage.sql.exec<SqlRow>("SELECT * FROM sites")) {
      const site = this.siteFrom(r as SqlRow);
      if (site.subdomains.some((s) => s.toLowerCase() === l)) return site;
    }
    // Also allow <siteId>.<ROOT_DOMAIN> implicitly.
    return this.getSite(l);
  }

  createSite(input: {
    id: string; name: string; instanceType: string; phpVersion: string;
    adminUser: string; adminPass: string;
  }): SiteRecord {
    this.ctx.storage.sql.exec<SqlRow>(
      `INSERT INTO sites (id, name, created_at, instance_type, php_version, admin_user, admin_pass)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      input.id, input.name, Date.now(), input.instanceType, input.phpVersion,
      input.adminUser, input.adminPass,
    );
    return this.getSite(input.id)!;
  }

  updateSite(id: string, patch: Partial<{
    name: string; instanceType: string; phpVersion: string;
    snapshotId: string | null; snapshotAt: number | null; lastActiveAt: number | null;
    adminPass: string; domains: string[]; subdomains: string[];
    autoBackup: boolean; maintenance: boolean; smtp: SmtpConfig;
  }>): void {
    const sets: string[] = [];
    const values: (string | number | null)[] = [];
    const map: Record<string, string> = {
      name: "name", instanceType: "instance_type", phpVersion: "php_version",
      snapshotId: "snapshot_id", snapshotAt: "snapshot_at",
      lastActiveAt: "last_active_at", adminPass: "admin_pass",
    };
    for (const [key, col] of Object.entries(map)) {
      const v = (patch as Record<string, unknown>)[key];
      if (v !== undefined) { sets.push(`${col} = ?`); values.push(v as string | number | null); }
    }
    if (patch.domains !== undefined) {
      sets.push("domains = ?"); values.push(JSON.stringify(patch.domains));
    }
    if (patch.subdomains !== undefined) {
      sets.push("subdomains = ?"); values.push(JSON.stringify(patch.subdomains));
    }
    if (patch.autoBackup !== undefined) {
      sets.push("auto_backup = ?"); values.push(patch.autoBackup ? 1 : 0);
    }
    if (patch.maintenance !== undefined) {
      sets.push("maintenance = ?"); values.push(patch.maintenance ? 1 : 0);
    }
    if (patch.smtp !== undefined) {
      sets.push("smtp = ?"); values.push(JSON.stringify(patch.smtp));
    }
    if (sets.length === 0) return;
    this.ctx.storage.sql.exec<SqlRow>(`UPDATE sites SET ${sets.join(", ")} WHERE id = ?`, ...values, id);
  }

  deleteSite(id: string): void {
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM snapshots WHERE site_id = ?", id);
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM r2_backups WHERE site_id = ?", id);
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM sites WHERE id = ?", id);
  }

  addSnapshot(s: SnapshotRecord): void {
    this.ctx.storage.sql.exec<SqlRow>(
      `INSERT OR REPLACE INTO snapshots (id, site_id, name, snapshot_id, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      s.id, s.siteId, s.name, s.snapshotId, s.size, s.createdAt,
    );
  }

  listSnapshots(siteId: string): SnapshotRecord[] {
    return Array.from(
      this.ctx.storage.sql.exec<SqlRow>(
        "SELECT * FROM snapshots WHERE site_id = ? ORDER BY created_at DESC", siteId,
      ),
    ).map((r) => {
      const row = r as SqlRow;
      return {
        id: String(row.id), siteId: String(row.site_id), name: String(row.name),
        snapshotId: String(row.snapshot_id), size: Number(row.size), createdAt: Number(row.created_at),
      };
    });
  }

  addR2Backup(b: R2BackupRecord): void {
    this.ctx.storage.sql.exec<SqlRow>(
      `INSERT OR REPLACE INTO r2_backups (id, site_id, key, name, size, created_at, kind)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      b.id, b.siteId, b.key, b.name, b.size, b.createdAt, b.kind,
    );
  }

  listR2Backups(siteId: string): R2BackupRecord[] {
    return Array.from(
      this.ctx.storage.sql.exec<SqlRow>(
        "SELECT * FROM r2_backups WHERE site_id = ? ORDER BY created_at DESC", siteId,
      ),
    ).map((r) => {
      const row = r as SqlRow;
      return {
        id: String(row.id), siteId: String(row.site_id), key: String(row.key),
        name: String(row.name), size: Number(row.size), createdAt: Number(row.created_at),
        kind: String(row.kind) as R2BackupRecord["kind"],
      };
    });
  }

  deleteR2Backup(id: string): void {
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM r2_backups WHERE id = ?", id);
  }

  log(ip: string, action: string, siteId: string | null, detail = ""): void {
    this.ctx.storage.sql.exec<SqlRow>(
      "INSERT INTO audit_log (id, ts, ip, action, site_id, detail) VALUES (?, ?, ?, ?, ?, ?)",
      crypto.randomUUID(), Date.now(), ip, action, siteId, detail.slice(0, 300),
    );
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM audit_log WHERE ts < ?", cutoff);
  }

  audit(limit = 100): AuditRecord[] {
    return Array.from(
      this.ctx.storage.sql.exec<SqlRow>("SELECT * FROM audit_log ORDER BY ts DESC LIMIT ?", limit),
    ).map((r) => {
      const row = r as SqlRow;
      return {
        id: String(row.id), ts: Number(row.ts), ip: String(row.ip),
        action: String(row.action), siteId: row.site_id == null ? null : String(row.site_id),
        detail: String(row.detail ?? ""),
      };
    });
  }
}
