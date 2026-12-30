import { DurableObject } from "cloudflare:workers";
import type { Env, SqlRow } from "./types";

/** Per-IP login rate limiter to protect the cPanel dashboard from brute force. */
export class LoginGuard extends DurableObject<Env> {
  private readonly maxAttempts = 8;
  private readonly windowMs = 15 * 60 * 1000;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec<SqlRow>(`
        CREATE TABLE IF NOT EXISTS attempts (
          ts INTEGER NOT NULL,
          ip TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_attempts_ts ON attempts(ts);
      `);
    });
  }

  async check(ip: string): Promise<{ allowed: boolean; retryAfterSec: number }> {
    const cutoff = Date.now() - this.windowMs;
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM attempts WHERE ts < ?", cutoff);
    const row = this.ctx.storage.sql.exec<SqlRow>(
      "SELECT COUNT(*) AS n, MIN(ts) AS first FROM attempts WHERE ip = ?",
      ip,
    ).one();
    const n = Number(row?.n ?? 0);
    if (n >= this.maxAttempts) {
      const retryAfterSec = Math.max(1, Math.ceil((Number(row?.first ?? 0) + this.windowMs - Date.now()) / 1000));
      return { allowed: false, retryAfterSec };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  async fail(ip: string): Promise<void> {
    this.ctx.storage.sql.exec<SqlRow>("INSERT INTO attempts (ts, ip) VALUES (?, ?)", Date.now(), ip);
  }

  async clear(ip: string): Promise<void> {
    this.ctx.storage.sql.exec<SqlRow>("DELETE FROM attempts WHERE ip = ?", ip);
  }
}
