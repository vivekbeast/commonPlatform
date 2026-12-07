export interface CfD1PreparedStatement {
  bind: (...values: unknown[]) => CfD1PreparedStatement;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
  run: () => Promise<{ meta?: { changes?: number } }>;
}

export interface CfD1Database {
  prepare: (sql: string) => CfD1PreparedStatement;
}

export interface CfKVNamespace {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
}

export interface CfWorkersAI {
  run: (model: string, input: Record<string, unknown>) => Promise<{ response?: unknown }>;
}

export interface CfEnrichQueue {
  send: (message: unknown) => Promise<void>;
}

export interface CommonGroundCfEnv {
  DB?: CfD1Database;
  KV?: CfKVNamespace;
  AI?: CfWorkersAI;
  ENRICH_QUEUE?: CfEnrichQueue;
  SESSION_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  TURNSTILE_SECRET?: string;
  NEXT_PUBLIC_TURNSTILE_SITEKEY?: string;
  TURNSTILE_HOSTNAMES?: string;
  CLOUDFLARE_ACCESS_TEAM_DOMAIN?: string;
  CLOUDFLARE_EDGE_URL?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  [key: string]: unknown;
}

export function isWorkersRuntime(): boolean {
  const g = globalThis as { WebSocketPair?: unknown };
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return Boolean(g.WebSocketPair) || ua === "Cloudflare-Workers";
}

export async function getCloudflareBindings(): Promise<CommonGroundCfEnv | null> {
  try {
    const cfWorkersId = "cloudflare:workers";
    const mod = (await import(/* @vite-ignore */ /* webpackIgnore: true */ cfWorkersId)) as {
      env?: CommonGroundCfEnv;
    };
    return mod?.env ?? null;
  } catch {
    return null;
  }
}

export async function getRuntimeEnv(key: string): Promise<string | undefined> {
  const cfEnv = await getCloudflareBindings();
  const cfVal = cfEnv?.[key];
  if (typeof cfVal === "string" && cfVal.length > 0) {
    return cfVal;
  }
  const nodeVal = typeof process !== "undefined" ? process.env?.[key] : undefined;
  return nodeVal && nodeVal.length > 0 ? nodeVal : undefined;
}
