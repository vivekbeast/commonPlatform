import { NextRequest, NextResponse } from "next/server";
import { getSql, SqlExecutor } from "@/lib/db";
import { AuthenticatedUser } from "@/types/outreach";

/**
 * Server-side sessions.
 *
 * - The browser holds a random 256-bit token in an HttpOnly cookie (JS can't read it).
 * - The database stores only SHA-256(token), so a leaked DB row can't be replayed.
 * - Sessions expire after 7 days of inactivity and 30 days absolute, and are deleted on logout.
 * - On HTTPS the cookie uses the __Host- prefix (Secure, host-only, Path=/), which blocks
 *   subdomain cookie injection.
 * - CSRF: SameSite=Lax plus an Origin check on every state-changing API call (middleware.ts).
 */

const IDLE_MS = 7 * 24 * 60 * 60 * 1000;
const ABSOLUTE_MS = 30 * 24 * 60 * 60 * 1000;
const TOUCH_EVERY_MS = 60 * 60 * 1000;
const COOKIE_SECURE = "__Host-cg_sid";
const COOKIE_DEV = "cg_sid";

declare global {
  var __cgSchemaVersion: number | undefined;
}

/** Bump when adding tables below, so long-lived processes pick them up. */
const SCHEMA_VERSION = 2;

/** Creates the newer tables on first use (works on D1 and node:sqlite). Mirrors migrations/0004. */
export async function ensureAppSchema(sql?: SqlExecutor): Promise<SqlExecutor> {
  const db = sql ?? (await getSql());
  if (globalThis.__cgSchemaVersion === SCHEMA_VERSION) return db;
  const statements = [
    `CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, user_agent TEXT, ip TEXT)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
    `CREATE TABLE IF NOT EXISTS scheduled_emails (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, founder_id TEXT NOT NULL,
      founder_name TEXT NOT NULL, startup_name TEXT NOT NULL, to_email TEXT NOT NULL,
      test_recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
      send_at TEXT NOT NULL, status TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS idx_sched_due ON scheduled_emails(status, send_at)`,
    `CREATE INDEX IF NOT EXISTS idx_sched_user ON scheduled_emails(user_id, send_at)`,
    `CREATE TABLE IF NOT EXISTS email_verifications (
      founder_id TEXT PRIMARY KEY, email TEXT NOT NULL, status TEXT NOT NULL,
      detail TEXT NOT NULL, method TEXT NOT NULL, checked_at TEXT NOT NULL)`,
  ];
  for (const s of statements) await db.run(s);
  globalThis.__cgSchemaVersion = SCHEMA_VERSION;
  return db;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashToken(token: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
}

function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function isHttps(req: NextRequest): boolean {
  return req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
}

function readToken(req: NextRequest): string | null {
  return req.cookies.get(COOKIE_SECURE)?.value || req.cookies.get(COOKIE_DEV)?.value || null;
}

export function setSessionCookie(res: NextResponse, req: NextRequest, token: string) {
  const secure = isHttps(req);
  res.cookies.set(secure ? COOKIE_SECURE : COOKIE_DEV, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(ABSOLUTE_MS / 1000),
  });
}

export function clearSessionCookie(res: NextResponse) {
  for (const name of [COOKIE_SECURE, COOKIE_DEV]) {
    res.cookies.set(name, "", { httpOnly: true, secure: name === COOKIE_SECURE, sameSite: "lax", path: "/", maxAge: 0 });
  }
}

export async function createSession(req: NextRequest, userId: string): Promise<string> {
  const db = await ensureAppSchema();
  const token = newToken();
  const now = Date.now();
  await db.run(
    `INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, user_agent, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    await hashToken(token),
    userId,
    new Date(now).toISOString(),
    new Date(now + IDLE_MS).toISOString(),
    new Date(now).toISOString(),
    (req.headers.get("user-agent") || "").slice(0, 200),
    req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null
  );
  // Opportunistic cleanup keeps the table small without a cron.
  await db.run(`DELETE FROM sessions WHERE expires_at < ?`, new Date(now).toISOString());
  return token;
}

/**
 * Signs the user in on this response. One active session per account: signing in anywhere
 * ends every other session for that user (other browsers and devices are signed out).
 */
export async function startSession(req: NextRequest, res: NextResponse, userId: string) {
  const old = readToken(req);
  if (old) await revokeToken(old);
  const token = await createSession(req, userId);
  const db = await ensureAppSchema();
  await db.run(`DELETE FROM sessions WHERE user_id = ? AND id != ?`, userId, await hashToken(token));
  setSessionCookie(res, req, token);
}

async function revokeToken(token: string) {
  const db = await ensureAppSchema();
  await db.run(`DELETE FROM sessions WHERE id = ?`, await hashToken(token));
}

export async function endSession(req: NextRequest, res: NextResponse) {
  const token = readToken(req);
  if (token) await revokeToken(token);
  clearSessionCookie(res);
}

export async function getUserFromSession(req: NextRequest): Promise<AuthenticatedUser | null> {
  const token = readToken(req);
  if (!token || token.length < 30 || token.length > 64) return null;
  const db = await ensureAppSchema();
  const id = await hashToken(token);
  const row = await db.get<Record<string, unknown>>(
    `SELECT s.id AS sid, s.created_at, s.expires_at, s.last_seen_at,
            u.id, u.email, u.full_name, u.role, u.auth_provider, u.avatar_url
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?`,
    id
  );
  if (!row) return null;

  const now = Date.now();
  const created = Date.parse(String(row.created_at));
  if (Date.parse(String(row.expires_at)) < now || now - created > ABSOLUTE_MS) {
    await db.run(`DELETE FROM sessions WHERE id = ?`, id);
    return null;
  }
  // Sliding idle window, written at most once an hour.
  if (now - Date.parse(String(row.last_seen_at)) > TOUCH_EVERY_MS) {
    await db.run(
      `UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?`,
      new Date(now).toISOString(),
      new Date(Math.min(now + IDLE_MS, created + ABSOLUTE_MS)).toISOString(),
      id
    );
  }
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    role: row.role === "moderator" ? "moderator" : "member",
    authProvider: row.auth_provider === "google" ? "google" : "password",
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
  };
}

export async function signOutEverywhere(userId: string) {
  const db = await ensureAppSchema();
  await db.run(`DELETE FROM sessions WHERE user_id = ?`, userId);
}
