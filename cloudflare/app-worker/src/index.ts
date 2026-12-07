/**
 * CommonGround 2.0 — Cloudflare Edge Worker
 * Runs across Cloudflare Workers, D1 (APAC SQLite), Workers KV, Queues, and Workers AI (Free Tier).
 */

interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
  run: () => Promise<unknown>;
}

interface D1DatabaseBinding {
  prepare: (sql: string) => D1PreparedStatement;
}

interface KVNamespaceBinding {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
}

interface QueueBinding {
  send: (message: unknown) => Promise<void>;
}

interface WorkersAIBinding {
  run: (model: string, input: Record<string, unknown>) => Promise<{ response?: string }>;
}

interface QueueMessage<T = unknown> {
  body: T;
  ack: () => void;
  retry: () => void;
}

interface MessageBatch<T = unknown> {
  messages: QueueMessage<T>[];
}

export interface Env {
  DB: D1DatabaseBinding;
  KV: KVNamespaceBinding;
  ENRICH_QUEUE: QueueBinding;
  AI: WorkersAIBinding;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  REACHER_URL?: string;
  REACHER_API_KEY?: string;
  ZEROBOUNCE_API_KEY?: string;
  HUNTER_API_KEY?: string;
}

/**
 * Cron (every 5 min): sends scheduled emails that are due, as TEST COPIES to the user's
 * own inbox (assignment safe mode). Mirrors src/lib/scheduler.ts processDue(): each row is
 * claimed with a conditional UPDATE first, so the app and the cron never both send it.
 */
async function runScheduledSends(env: Env): Promise<void> {
  const now = new Date().toISOString();
  const due = await env.DB.prepare(
    `SELECT * FROM scheduled_emails WHERE status = 'scheduled' AND send_at <= ? ORDER BY send_at LIMIT 25`
  )
    .bind(now)
    .all<Record<string, string>>();

  for (const row of due.results) {
    const claim = (await env.DB.prepare(
      `UPDATE scheduled_emails SET status = 'sending', updated_at = ? WHERE id = ? AND status = 'scheduled'`
    )
      .bind(now, row.id)
      .run()) as { meta?: { changes?: number } };
    if (!claim?.meta?.changes) continue;

    // Only ever the account's own sign-in email (never the editable profile field).
    const account = await env.DB.prepare(`SELECT email FROM users WHERE id = ?`)
      .bind(row.user_id)
      .first<{ email?: string }>();
    const to = account?.email || "";

    let status = "due";
    let note = "No mail service on the server. Open it in Gmail to send.";
    if (env.RESEND_API_KEY && to) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: env.RESEND_FROM || "CommonGround <onboarding@resend.dev>",
          to: [to],
          subject: `[Test] ${row.subject}`,
          text: `Test copy (scheduled for ${new Date(row.send_at).toUTCString()}). In a real send this would go to ${row.founder_name} at ${row.startup_name}.

---

${row.body}`,
        }),
      });
      status = r.ok ? "sent-test" : "failed";
      note = r.ok ? `Test copy sent to ${to}` : "Mail service refused the send";
    }
    await env.DB.prepare(`UPDATE scheduled_emails SET status = ?, note = ?, updated_at = ? WHERE id = ?`)
      .bind(status, note, new Date().toISOString(), row.id)
      .run();
  }
}

function withSecurityHeaders(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  return new Response(res.body, { status: res.status, headers });
}

function jsonResponse(data: unknown, status = 200): Response {
  return withSecurityHeaders(
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    })
  );
}

async function checkKvRateLimit(
  kv: KVNamespaceBinding,
  key: string,
  maxPerMinute: number
): Promise<boolean> {
  const bucketKey = `rl:${key}:${Math.floor(Date.now() / 60000)}`;
  const currentRaw = await kv.get(bucketKey);
  const current = currentRaw ? Number(currentRaw) : 0;
  if (current >= maxPerMinute) return false;
  await kv.put(bucketKey, String(current + 1), { expirationTtl: 120 });
  return true;
}

async function verifyDnsOverHttps(domain: string): Promise<{
  provider: string;
  dmarcPolicy: string | null;
}> {
  const [mxRes, dmarcRes] = await Promise.all([
    fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {
      headers: { Accept: "application/dns-json" },
    }).catch(() => null),
    fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_dmarc.${domain}`)}&type=TXT`,
      { headers: { Accept: "application/dns-json" } }
    ).catch(() => null),
  ]);

  let provider = "Unresolved";
  if (mxRes && mxRes.ok) {
    const mxJson = (await mxRes.json()) as { Answer?: { data: string }[] };
    const hosts = (mxJson.Answer || []).map((a) => a.data.toLowerCase()).join(" ");
    if (hosts.includes("google") || hosts.includes("aspmx")) provider = "Google Workspace";
    else if (hosts.includes("outlook")) provider = "Microsoft 365";
    else if (hosts) provider = "Custom / Zoho";
  }

  let dmarcPolicy: string | null = null;
  if (dmarcRes && dmarcRes.ok) {
    const dJson = (await dmarcRes.json()) as { Answer?: { data: string }[] };
    const txt = (dJson.Answer || []).map((a) => a.data).find((t) => t.toLowerCase().includes("v=dmarc1"));
    const m = txt?.match(/p=([a-z]+)/i);
    if (m) dmarcPolicy = `p=${m[1].toLowerCase()}`;
  }

  return { provider, dmarcPolicy };
}

/**
 * Cron: verifies founder mailboxes a few at a time (new ones, or older than 30 days).
 * Workers can't open port 25, so the RCPT check itself runs at the verifier
 * (self-hosted Reacher on a port-25 server, Reacher's API, ZeroBounce or Hunter);
 * this worker does the queueing, the MX check over DNS-over-HTTPS, and stores results in D1.
 * Mirrors src/lib/email-verification.ts.
 */
async function runVerifications(env: Env): Promise<void> {
  const method = env.REACHER_URL ? "reacher" : env.ZEROBOUNCE_API_KEY ? "zerobounce" : env.HUNTER_API_KEY ? "hunter" : "mx-only";
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const batch = await env.DB.prepare(
    `SELECT f.id, f.safe_demo_email AS email, f.domain
       FROM founders f LEFT JOIN email_verifications v ON v.founder_id = f.id
      WHERE v.founder_id IS NULL OR v.checked_at < ? OR (v.method = 'mx-only' AND ? != 'mx-only')
      LIMIT 5`
  )
    .bind(cutoff, method)
    .all<{ id: string; email: string; domain: string }>();

  for (const f of batch.results) {
    let status = "unknown";
    let detail = "";
    const dns = await verifyDnsOverHttps(f.domain);
    if (dns.provider === "Unresolved") {
      status = "invalid";
      detail = `${f.domain} has no mail servers`;
    } else if (method === "mx-only") {
      detail = `${f.domain} receives mail via ${dns.provider}; mailbox not checked`;
    } else {
      try {
        if (method === "reacher") {
          const r = await fetch(`${env.REACHER_URL!.replace(/\/$/, "")}/v0/check_email`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(env.REACHER_API_KEY ? { Authorization: env.REACHER_API_KEY, "x-reacher-secret": env.REACHER_API_KEY } : {}) },
            body: JSON.stringify({ to_email: f.email }),
          });
          const j = (await r.json().catch(() => ({}))) as { is_reachable?: string; smtp?: { is_catch_all?: boolean } };
          const s = (j.is_reachable || "").toLowerCase();
          status = s === "safe" ? "verified" : s === "invalid" ? "invalid" : s === "risky" ? "risky" : "unknown";
          detail = s === "risky" && j.smtp?.is_catch_all ? "Catch-all domain" : `Reacher: ${s || r.status}`;
        } else if (method === "zerobounce") {
          const r = await fetch(`https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(env.ZEROBOUNCE_API_KEY!)}&email=${encodeURIComponent(f.email)}`);
          const j = (await r.json().catch(() => ({}))) as { status?: string };
          const s = (j.status || "").toLowerCase();
          status = s === "valid" ? "verified" : s === "invalid" ? "invalid" : s === "catch-all" ? "risky" : "unknown";
          detail = `ZeroBounce: ${s || r.status}`;
        } else {
          const r = await fetch(`https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(f.email)}&api_key=${encodeURIComponent(env.HUNTER_API_KEY!)}`);
          const j = (await r.json().catch(() => ({}))) as { data?: { status?: string } };
          const s = (j.data?.status || "").toLowerCase();
          status = s === "valid" ? "verified" : s === "invalid" ? "invalid" : s === "accept_all" ? "risky" : "unknown";
          detail = `Hunter: ${s || r.status}`;
        }
      } catch {
        detail = "Verifier didn't answer";
      }
    }
    await env.DB.prepare(
      `INSERT INTO email_verifications (founder_id, email, status, detail, method, checked_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(founder_id) DO UPDATE SET email = excluded.email, status = excluded.status,
         detail = excluded.detail, method = excluded.method, checked_at = excluded.checked_at`
    )
      .bind(f.id, f.email, status, detail, method, new Date().toISOString())
      .run();
  }
}

const edgeWorker = {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") {
      return withSecurityHeaders(new Response(null, { status: 204 }));
    }

    const url = new URL(req.url);
    const ip = req.headers.get("cf-connecting-ip") || "unknown";

    if (url.pathname === "/api/health") {
      const counts = await env.DB.prepare(
        "SELECT (SELECT COUNT(*) FROM companies) AS companies, (SELECT COUNT(*) FROM people) AS people, (SELECT COUNT(*) FROM contact_points) AS contacts, (SELECT COUNT(*) FROM opportunities) AS opportunities"
      ).first();

      return jsonResponse({
        ok: true,
        runtime: "cloudflare-workers",
        bindings: {
          d1: Boolean(env.DB),
          kv: Boolean(env.KV),
          queue: Boolean(env.ENRICH_QUEUE),
          workersAi: Boolean(env.AI),
        },
        counts,
        checkedAt: new Date().toISOString(),
      });
    }

    if (url.pathname === "/api/companies" && req.method === "GET") {
      const sector = (url.searchParams.get("sector") || "").trim();
      const cacheKey = `companies:v1:${sector || "all"}`;
      const cached = await env.KV.get(cacheKey);
      if (cached) {
        return withSecurityHeaders(
          new Response(cached, {
            status: 200,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "X-Cache": "KV-HIT",
            },
          })
        );
      }

      const stmt = sector
        ? env.DB.prepare(
            `SELECT c.id, c.name, c.domain, c.website, c.city, c.stage, c.sector, c.one_liner,
                    p.name AS founder_name, p.role AS founder_role,
                    cp.email AS corporate_email, cp.confidence_status
             FROM companies c
             LEFT JOIN people p ON p.company_id = c.id
             LEFT JOIN contact_points cp ON cp.person_id = p.id AND cp.category = 'Founder'
             WHERE c.sector = ?
             ORDER BY c.name ASC`
          ).bind(sector)
        : env.DB.prepare(
            `SELECT c.id, c.name, c.domain, c.website, c.city, c.stage, c.sector, c.one_liner,
                    p.name AS founder_name, p.role AS founder_role,
                    cp.email AS corporate_email, cp.confidence_status
             FROM companies c
             LEFT JOIN people p ON p.company_id = c.id
             LEFT JOIN contact_points cp ON cp.person_id = p.id AND cp.category = 'Founder'
             ORDER BY c.name ASC`
          );

      const { results } = await stmt.all();
      const payload = JSON.stringify({ total: results.length, companies: results });
      await env.KV.put(cacheKey, payload, { expirationTtl: 60 });
      return withSecurityHeaders(
        new Response(payload, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "X-Cache": "KV-MISS",
          },
        })
      );
    }

    if (url.pathname === "/api/enrich" && req.method === "POST") {
      const allowed = await checkKvRateLimit(env.KV, `enrich:${ip}`, 10);
      if (!allowed) {
        return jsonResponse({ error: "Rate limit exceeded (10/min)" }, 429);
      }
      const body = (await req.json().catch(() => ({}))) as { domain?: string };
      const domain = (body.domain || "").trim().toLowerCase();
      if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
        return jsonResponse({ error: "Provide a valid domain to enqueue." }, 400);
      }

      await env.ENRICH_QUEUE.send({
        type: "enrich_company_domain",
        domain,
        requestedAt: new Date().toISOString(),
      });
      return jsonResponse({ queued: true, domain }, 202);
    }

    if (url.pathname === "/api/ai/draft" && req.method === "POST") {
      const allowed = await checkKvRateLimit(env.KV, `ai:${ip}`, 12);
      if (!allowed) {
        return jsonResponse({ error: "Workers AI rate limit exceeded (12/min)" }, 429);
      }

      const body = (await req.json().catch(() => ({}))) as {
        systemPrompt?: string;
        userPrompt?: string;
        model?: string;
        maxTokens?: number;
      };
      if (!body.userPrompt || body.userPrompt.length > 24_000) {
        return jsonResponse({ error: "Missing or oversized userPrompt" }, 400);
      }
      // Only these two models; the 70B one is used once per resume upload for extraction.
      const ALLOWED = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];
      const model = ALLOWED.includes(body.model || "") ? body.model! : ALLOWED[0];
      const maxTokens = Math.min(1200, Math.max(64, Number(body.maxTokens) || 380));

      try {
        const aiRes = await env.AI.run(model, {
          messages: [
            {
              role: "system",
              content:
                body.systemPrompt ||
                "You write concise, fact-grounded cold emails under 115 words. Return JSON with keys subject and body.",
            },
            { role: "user", content: body.userPrompt },
          ],
          max_tokens: maxTokens,
          temperature: maxTokens > 380 ? 0 : 0.3,
        });
        return jsonResponse({
          ok: true,
          model,
          response: aiRes?.response || "",
        });
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : "Workers AI invocation failed" },
          502
        );
      }
    }

    // Root HTML landing view powered by Cloudflare D1 live data
    if (url.pathname === "/") {
      const counts = await env.DB.prepare(
        "SELECT (SELECT COUNT(*) FROM companies) AS companies, (SELECT COUNT(*) FROM people) AS people, (SELECT COUNT(*) FROM contact_points) AS contacts"
      ).first<{ companies: number; people: number; contacts: number }>();

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>CommonGround 2.0 — Cloudflare Edge API & D1 Explorer</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#faf7f4;color:#221f1c;max-width:860px;margin:48px auto;padding:0 20px;line-height:1.55}
    .card{background:#fffdf9;border:1px solid #e3dcd3;border-radius:12px;padding:24px;margin-top:20px}
    .badge{display:inline-block;background:#eef7f1;color:#1b6b3a;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:600}
    code{background:#f1ebe3;padding:2px 6px;border-radius:4px;font-size:13px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-top:16px}
    .stat{background:#f7f2ec;padding:14px;border-radius:8px}
    .num{font-size:26px;font-weight:700;margin-top:4px}
  </style>
</head>
<body>
  <span class="badge">Cloudflare Workers + D1 + KV + Queues + Workers AI</span>
  <h1>CommonGround 2.0 Edge Infrastructure</h1>
  <p>Live APAC edge API backing the CommonGround Indian startup opportunity &amp; cold-outreach workbench.</p>
  <div class="card">
    <strong>Live D1 Relational Counts (<code>commonground-v2</code>)</strong>
    <div class="grid">
      <div class="stat"><div>Indian Startups</div><div class="num">${counts?.companies ?? 0}</div></div>
      <div class="stat"><div>Founders &amp; Leaders</div><div class="num">${counts?.people ?? 0}</div></div>
      <div class="stat"><div>Contact Points</div><div class="num">${counts?.contacts ?? 0}</div></div>
    </div>
  </div>
  <div class="card">
    <strong>Edge Endpoints</strong>
    <ul>
      <li><a href="/api/health"><code>GET /api/health</code></a> — Live bindings &amp; D1 health check</li>
      <li><a href="/api/companies"><code>GET /api/companies</code></a> — KV-cached Indian startups &amp; contacts from D1</li>
      <li><code>POST /api/enrich</code> — Push domain enrichment task to Cloudflare Queue</li>
      <li><code>POST /api/ai/draft</code> — Free Cloudflare Workers AI inference</li>
    </ul>
  </div>
</body>
</html>`;

      return withSecurityHeaders(
        new Response(html, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        })
      );
    }

    return jsonResponse({ error: "Not found" }, 404);
  },

  async queue(batch: MessageBatch<{ domain?: string }>, env: Env): Promise<void> {
    for (const msg of batch.messages) {
      const domain = msg.body?.domain?.trim().toLowerCase();
      if (!domain) {
        msg.ack();
        continue;
      }

      try {
        const dnsInfo = await verifyDnsOverHttps(domain);
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO verifications (id, domain, mx_provider, has_spf, dmarc_policy, checked_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(
            `ver-${crypto.randomUUID().slice(0, 10)}`,
            domain,
            dnsInfo.provider,
            0,
            dnsInfo.dmarcPolicy,
            now
          )
          .run();

        await env.DB.prepare(
          `INSERT INTO audit_logs (id, actor, action, target, detail, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(
            `aud-${crypto.randomUUID().slice(0, 10)}`,
            "cloudflare-queue-worker",
            "domain_enriched",
            domain,
            `MX=${dnsInfo.provider}, DMARC=${dnsInfo.dmarcPolicy || "none"}`,
            now
          )
          .run();

        msg.ack();
      } catch {
        msg.retry();
      }
    }
  },
};

export default {
  ...edgeWorker,
  async scheduled(_controller: unknown, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }) {
    ctx.waitUntil(Promise.all([runScheduledSends(env), runVerifications(env)]));
  },
};
