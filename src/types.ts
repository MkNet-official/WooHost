import type { Registry } from "./registry";
import type { WooSite } from "./site";
import type { LoginGuard } from "./guard";

export type PhpVersion = "php82" | "php83" | "php84";
export type InstanceType =
  | "lite" | "basic"
  | "standard-1" | "standard-2" | "standard-3" | "standard-4";

export interface SmtpConfig {
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  pass: string;
  secure: "tls" | "ssl" | "none";
  from: string;
  fromName: string;
}

export interface SiteRecord {
  id: string;
  name: string;
  createdAt: number;
  instanceType: InstanceType;
  phpVersion: PhpVersion;
  snapshotId: string | null;
  snapshotAt: number | null;
  lastActiveAt: number | null;
  adminUser: string;
  adminPass: string;
  domains: string[];
  subdomains: string[];
  autoBackup: boolean;
  maintenance: boolean;
  smtp: SmtpConfig;
}

export interface SnapshotRecord {
  id: string;
  siteId: string;
  name: string;
  snapshotId: string;
  size: number;
  createdAt: number;
}

export interface R2BackupRecord {
  id: string;
  siteId: string;
  key: string;
  name: string;
  size: number;
  createdAt: number;
  kind: "Scheduled" | "Manual" | "Pre-deploy" | "Pre-restore" | "PHP change";
}

export interface AuditRecord {
  id: string;
  ts: number;
  ip: string;
  action: string;
  siteId: string | null;
  detail: string;
}

export interface Env {
  SITE: DurableObjectNamespace<WooSite>;
  REGISTRY: DurableObjectNamespace<Registry>;
  LOGIN_GUARD: DurableObjectNamespace<LoginGuard>;
  BACKUPS: R2Bucket;
  PANEL_TOKEN: string;
  INSTANCE_TYPE: string;
  IDLE_MS: string;
  MAX_SITES: string;
  MAX_BACKUPS_PER_SITE: string;
  AUTO_BACKUP: string;
  ROOT_DOMAIN: string;
  // Free-plan origin mode (Workers Free + Cloudflare Tunnel / free PHP host):
  ORIGIN_URL?: string;
  ORIGIN_TOKEN?: string;
  ORIGIN_ACCESS_CLIENT_ID?: string;
  ORIGIN_ACCESS_CLIENT_SECRET?: string;
  ORIGIN_MODE?: string;
}

export type SqlRow = Record<string, string | number | ArrayBuffer | null>;
