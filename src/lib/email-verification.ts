import { getRuntimeEnv } from "@/lib/cf-env";
import { inspectDomainDns } from "@/lib/dns-inspect";
import { getFounderById, listAllFounders } from "@/lib/db";
import { ensureAppSchema } from "@/lib/sessions";

/**
 * Mailbox verification, split across two places:
 *
 *   Cloudflare (this code)            the verifier (outside Cloudflare)
 *   - syntax + MX over DNS-over-HTTPS  - the port-25 RCPT check + catch-all probe
 *   - queueing, cron, storing in D1     (Workers can't open port 25)
 *
 * The verifier is chosen by whichever secret is set:
 *   REACHER_URL (+ REACHER_API_KEY)  self-hosted Reacher on a port-25 server, or Reacher's hosted API
 *   ZEROBOUNCE_API_KEY               ZeroBounce
 *   HUNTER_API_KEY                   Hunter
 * With none set we still do syntax + MX, and say plainly that the mailbox wasn't checked.
 */

export type VerificationStatus = "verified" | "risky" | "invalid" | "unknown";

export interface VerificationResult {
  founderId: string;
  email: string;
  status: VerificationStatus;
  detail: string;
  method: "reacher" | "zerobounce" | "hunter" | "mx-only";
  checkedAt: string;
}

const SYNTAX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;

export async function verifierMethod(): Promise<VerificationResult["method"]> {
  if (await getRuntimeEnv("REACHER_URL")) return "reacher";
  if (await getRuntimeEnv("ZEROBOUNCE_API_KEY")) return "zerobounce";
  if (await getRuntimeEnv("HUNTER_API_KEY")) return "hunter";
  return "mx-only";
}

async function callVerifier(
  method: VerificationResult["method"],
  email: string
): Promise<{ status: VerificationStatus; detail: string }> {
  const timeout = AbortSignal.timeout(20_000);

  if (method === "reacher") {
    const base = ((await getRuntimeEnv("REACHER_URL")) || "").replace(/\/$/, "");
    const key = await getRuntimeEnv("REACHER_API_KEY");
    const r = await fetch(`${base}/v0/check_email`, {
      method: "POST",
      signal: timeout,
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: key, "x-reacher-secret": key } : {}) },
      body: JSON.stringify({ to_email: email }),
    });
    const j = (await r.json().catch(() => ({}))) as { is_reachable?: string; smtp?: { is_catch_all?: boolean } };
    const s = (j.is_reachable || "").toLowerCase();
    if (s === "safe") return { status: "verified", detail: "Mail server confirmed the mailbox" };
    if (s === "invalid") return { status: "invalid", detail: "Mail server rejected the address" };
    if (s === "risky") return { status: "risky", detail: j.smtp?.is_catch_all ? "Catch-all domain" : "Risky" };
    return { status: "unknown", detail: `Inconclusive (${s || `HTTP ${r.status}`})` };
  }

  if (method === "zerobounce") {
    const key = (await getRuntimeEnv("ZEROBOUNCE_API_KEY")) || "";
    const r = await fetch(
      `https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(key)}&email=${encodeURIComponent(email)}`,
      { signal: timeout }
    );
    const j = (await r.json().catch(() => ({}))) as { status?: string; sub_status?: string };
    const s = (j.status || "").toLowerCase();
    if (s === "valid") return { status: "verified", detail: "Mail server confirmed the mailbox" };
    if (s === "invalid") return { status: "invalid", detail: `Rejected (${j.sub_status || "invalid"})` };
    if (s === "catch-all") return { status: "risky", detail: "Catch-all domain" };
    return { status: "unknown", detail: `Inconclusive (${s || `HTTP ${r.status}`})` };
  }

  if (method === "hunter") {
    const key = (await getRuntimeEnv("HUNTER_API_KEY")) || "";
    const r = await fetch(
      `https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(email)}&api_key=${encodeURIComponent(key)}`,
      { signal: timeout }
    );
    const j = (await r.json().catch(() => ({}))) as { data?: { status?: string } };
    const s = (j.data?.status || "").toLowerCase();
    if (s === "valid") return { status: "verified", detail: "Mail server confirmed the mailbox" };
    if (s === "invalid") return { status: "invalid", detail: "Mail server rejected the address" };
    if (s === "accept_all") return { status: "risky", detail: "Catch-all domain" };
    return { status: "unknown", detail: `Inconclusive (${s || `HTTP ${r.status}`})` };
  }

  return { status: "unknown", detail: "Domain receives mail; mailbox not checked (no verifier connected)" };
}

/** Full pipeline for one founder: syntax -> MX (DoH) -> verifier. Stores the result in D1. */
export async function verifyFounderEmail(founderId: string): Promise<VerificationResult | null> {
  const f = await getFounderById(founderId);
  if (!f) return null;
  const email = f.safeDemoEmail.toLowerCase();
  const method = await verifierMethod();
  let outcome: { status: VerificationStatus; detail: string };

  if (!SYNTAX.test(email)) outcome = { status: "invalid", detail: "Not a valid address" };
  else {
    const dns = await inspectDomainDns(f.domain);
    if (!dns.resolved) outcome = { status: "invalid", detail: `${f.domain} has no mail servers` };
    else {
      try {
        outcome = await callVerifier(method, email);
      } catch {
        outcome = { status: "unknown", detail: "Verifier didn't answer in time" };
      }
      if (method === "mx-only") outcome.detail = `${f.domain} receives mail via ${dns.provider}; mailbox not checked`;
    }
  }

  const result: VerificationResult = { founderId, email, ...outcome, method, checkedAt: new Date().toISOString() };
  const db = await ensureAppSchema();
  await db.run(
    `INSERT INTO email_verifications (founder_id, email, status, detail, method, checked_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(founder_id) DO UPDATE SET email = excluded.email, status = excluded.status,
       detail = excluded.detail, method = excluded.method, checked_at = excluded.checked_at`,
    result.founderId, result.email, result.status, result.detail, result.method, result.checkedAt
  );
  return result;
}

export async function listVerifications(): Promise<Map<string, VerificationResult>> {
  const db = await ensureAppSchema();
  const rows = await db.all<Record<string, string>>(`SELECT * FROM email_verifications`);
  return new Map(
    rows.map((r) => [
      r.founder_id,
      {
        founderId: r.founder_id,
        email: r.email,
        status: r.status as VerificationStatus,
        detail: r.detail,
        method: r.method as VerificationResult["method"],
        checkedAt: r.checked_at,
      },
    ])
  );
}

/** Batch job (cron / manual): checks founders never verified, or verified more than 30 days ago. */
export async function verifyStale(limit = 10): Promise<VerificationResult[]> {
  const existing = await listVerifications();
  const method = await verifierMethod();
  const cutoff = Date.now() - 30 * 86_400_000;
  const stale = (await listAllFounders())
    .filter((f) => {
      const v = existing.get(f.id);
      if (!v) return true;
      // MX-only results get upgraded as soon as a real verifier is connected.
      if (v.method === "mx-only" && method !== "mx-only") return true;
      return Date.parse(v.checkedAt) < cutoff;
    })
    .slice(0, limit);
  const out: VerificationResult[] = [];
  for (const f of stale) {
    const r = await verifyFounderEmail(f.id);
    if (r) out.push(r);
  }
  return out;
}
