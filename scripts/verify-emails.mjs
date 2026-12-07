/**
 * Verifies every founder address in src/data/founders.ts and writes
 * src/data/email-verification.json, which the app reads to label each address.
 *
 *   Steps per address:  syntax -> MX lookup -> mailbox check -> catch-all detection
 *   Tags:               verified | risky (catch-all) | invalid | unknown
 *
 * Mailbox check, pick ONE (keys are read from the environment, never stored):
 *   node scripts/verify-emails.mjs --smtp                 # direct RCPT check, needs outbound port 25
 *   ZEROBOUNCE_API_KEY=... node scripts/verify-emails.mjs # ZeroBounce free credits
 *   HUNTER_API_KEY=...     node scripts/verify-emails.mjs # Hunter free verifications
 *   REACHER_URL=http://localhost:8080 node scripts/verify-emails.mjs
 *                                                         # Reacher (open source), self-hosted via
 *                                                         # `docker run -p 8080:8080 reacherhq/backend`
 *                                                         # (needs port 25), or REACHER_URL=https://api.reacher.email
 *                                                         # plus REACHER_API_KEY for their hosted API
 *   node scripts/verify-emails.mjs                        # syntax + MX only (mailbox = unknown)
 *
 * The SMTP check never sends mail: it opens a session, asks the server whether it would
 * accept the recipient (RCPT TO), then QUITs. One probe per address, plus one random
 * address per domain to detect catch-all servers.
 */
import dns from "node:dns/promises";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const PAID_PRICE_PER_EMAIL = 0.008; // USD, typical pay-as-you-go verifier price (check current pricing)
const OUT = path.resolve("src/data/email-verification.json");

// ---------- load founders (same regex approach as the other scripts) ----------
const src = fs.readFileSync(path.resolve("src/data/founders.ts"), "utf8");
const founders = [];
for (const block of src.split(/\n  \{\n/).slice(1)) {
  const get = (k) => block.match(new RegExp(`\\b${k}: "([^"]*)"`))?.[1];
  const id = get("id");
  const email = get("safeDemoEmail");
  if (id && email) founders.push({ id, name: get("name"), domain: get("domain"), email: email.toLowerCase() });
}

// ---------- checks ----------
const SYNTAX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;

const mxCache = new Map();
async function mxFor(domain) {
  if (!mxCache.has(domain)) {
    mxCache.set(
      domain,
      dns
        .resolveMx(domain)
        .then((r) => r.sort((a, b) => a.priority - b.priority).map((x) => x.exchange))
        .catch(() => [])
    );
  }
  return mxCache.get(domain);
}

function smtpProbe(host, rcpts, timeoutMs = 12000) {
  // Resolves to an array of reply codes, one per recipient, or null on connection failure.
  return new Promise((resolve) => {
    const sock = net.connect(25, host);
    const codes = [];
    let stage = 0;
    let buf = "";
    const finish = (v) => {
      try { sock.write("QUIT\r\n"); } catch {}
      sock.destroy();
      resolve(v);
    };
    sock.setTimeout(timeoutMs, () => finish(null));
    sock.on("error", () => finish(null));
    sock.on("data", (d) => {
      buf += d.toString();
      if (!/\r?\n$/.test(buf)) return;
      const lines = buf.trim().split(/\r?\n/);
      const last = lines[lines.length - 1];
      if (/^\d{3}-/.test(last)) return; // multi-line reply continues
      buf = "";
      const code = Number(last.slice(0, 3));
      if (stage === 0) { stage = 1; return sock.write("EHLO verify.local\r\n"); }
      if (stage === 1) { stage = 2; return sock.write("MAIL FROM:<>\r\n"); }
      if (stage === 2) {
        if (code >= 400) return finish(null);
        stage = 3;
        return sock.write(`RCPT TO:<${rcpts[0]}>\r\n`);
      }
      codes.push(code);
      if (codes.length < rcpts.length) return sock.write(`RCPT TO:<${rcpts[codes.length]}>\r\n`);
      finish(codes);
    });
  });
}

async function checkSmtp(f, mx) {
  const random = `cg-probe-${Math.random().toString(36).slice(2, 10)}@${f.domain}`;
  const codes = await smtpProbe(mx[0], [f.email, random]);
  if (!codes) return { status: "unknown", detail: "Mail server didn't answer (port 25 blocked or greylisted)" };
  const [real, fake] = codes;
  if (real >= 500) return { status: "invalid", detail: `Server rejected the address (${real})` };
  if (real === 250 && fake === 250) return { status: "risky", detail: "Catch-all server: accepts any address" };
  if (real === 250) return { status: "verified", detail: "Server accepted this mailbox and rejected a random one" };
  return { status: "unknown", detail: `Inconclusive reply (${real})` };
}

async function checkZeroBounce(f, key) {
  const r = await fetch(`https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(key)}&email=${encodeURIComponent(f.email)}`);
  const j = await r.json().catch(() => ({}));
  const s = String(j.status || "").toLowerCase();
  if (s === "valid") return { status: "verified", detail: "ZeroBounce: valid" };
  if (s === "invalid") return { status: "invalid", detail: `ZeroBounce: invalid (${j.sub_status || "—"})` };
  if (s === "catch-all") return { status: "risky", detail: "ZeroBounce: catch-all" };
  return { status: "unknown", detail: `ZeroBounce: ${s || j.error || "no answer"}` };
}

async function checkHunter(f, key) {
  const r = await fetch(`https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(f.email)}&api_key=${encodeURIComponent(key)}`);
  const j = await r.json().catch(() => ({}));
  const s = String(j.data?.status || "").toLowerCase();
  if (s === "valid") return { status: "verified", detail: "Hunter: valid" };
  if (s === "invalid") return { status: "invalid", detail: "Hunter: invalid" };
  if (s === "accept_all") return { status: "risky", detail: "Hunter: accept-all (catch-all)" };
  return { status: "unknown", detail: `Hunter: ${s || j.errors?.[0]?.details || "no answer"}` };
}

async function checkReacher(f, baseUrl, key) {
  const r = await fetch(`${baseUrl.replace(/\/$/, "")}/v0/check_email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: key, "x-reacher-secret": key } : {}) },
    body: JSON.stringify({ to_email: f.email }),
  });
  const j = await r.json().catch(() => ({}));
  const s = String(j.is_reachable || "").toLowerCase();
  if (s === "safe") return { status: "verified", detail: "Reacher: safe (mailbox exists)" };
  if (s === "invalid") return { status: "invalid", detail: "Reacher: invalid" };
  if (s === "risky") {
    return { status: "risky", detail: j.smtp?.is_catch_all ? "Reacher: catch-all domain" : "Reacher: risky" };
  }
  return { status: "unknown", detail: `Reacher: ${s || j.error || "no answer"}` };
}

// ---------- run ----------
const mode = process.argv.includes("--smtp")
  ? "smtp"
  : process.env.REACHER_URL
    ? "reacher"
    : process.env.ZEROBOUNCE_API_KEY
    ? "zerobounce"
    : process.env.HUNTER_API_KEY
      ? "hunter"
      : "mx-only";
console.log(`Verifying ${founders.length} founder addresses · mailbox check: ${mode}\n`);

const results = {};
for (const f of founders) {
  let r;
  if (!SYNTAX.test(f.email)) r = { status: "invalid", detail: "Bad syntax" };
  else {
    const mx = await mxFor(f.domain);
    if (!mx.length) r = { status: "invalid", detail: "Domain has no MX records" };
    else if (mode === "smtp") r = await checkSmtp(f, mx);
    else if (mode === "zerobounce") r = await checkZeroBounce(f, process.env.ZEROBOUNCE_API_KEY);
    else if (mode === "hunter") r = await checkHunter(f, process.env.HUNTER_API_KEY);
    else if (mode === "reacher") r = await checkReacher(f, process.env.REACHER_URL, process.env.REACHER_API_KEY);
    else r = { status: "unknown", detail: `Domain receives mail (${mx[0]}); mailbox not checked` };
    r.mx = mx[0];
  }
  results[f.id] = { email: f.email, ...r, method: mode };
  console.log(`${r.status.padEnd(9)} ${f.email.padEnd(38)} ${r.detail}`);
  if (mode !== "mx-only" && mode !== "smtp") await new Promise((res) => setTimeout(res, 400)); // be polite to APIs
}

const counts = { verified: 0, risky: 0, invalid: 0, unknown: 0 };
for (const r of Object.values(results)) counts[r.status] += 1;
const n = founders.length;
const needPaid = counts.risky + counts.unknown;
const perThousandPaid = (needPaid / n) * 1000 * PAID_PRICE_PER_EMAIL;

fs.writeFileSync(
  OUT,
  JSON.stringify({ checkedAt: new Date().toISOString(), method: mode, counts, results }, null, 2) + "\n"
);

console.log(`\nSummary (${n} addresses): ${JSON.stringify(counts)}`);
console.log(
  `Cost per 1,000 founders if free checks run first and only risky/unknown go to a paid verifier at $${PAID_PRICE_PER_EMAIL}/email: ` +
    `~$${perThousandPaid.toFixed(2)} (vs $${(1000 * PAID_PRICE_PER_EMAIL).toFixed(2)} verifying everything).`
);
console.log(`Wrote ${path.relative(process.cwd(), OUT)}`);
