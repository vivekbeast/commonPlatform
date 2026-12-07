/**
 * CommonGround 2.0 — Cloudflare Email Routing Worker (Option A: Forward-to-CommonGround)
 * Receives user-forwarded job alerts on jobs-<token>@inbox.commonground.in,
 * extracts structured Opportunity Graph entities, enforces domain qualification,
 * writes metadata to D1, enqueues async company enrichment, and discards the raw message body.
 */

interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  run: () => Promise<unknown>;
}

interface D1DatabaseBinding {
  prepare: (sql: string) => D1PreparedStatement;
}

interface QueueBinding {
  send: (msg: unknown) => Promise<void>;
}

interface Env {
  DB: D1DatabaseBinding;
  ENRICH_QUEUE?: QueueBinding;
}

interface ForwardedMessage {
  from: string;
  to: string;
  headers: Headers;
  raw: ReadableStream<Uint8Array>;
}

const KNOWN_AGGREGATORS = ["glassdoor", "wellfound", "linkedin", "naukri", "instahyre", "ycombinator", "greenhouse", "lever"];

function extractOpportunityMetadata(rawText: string, subject: string, fromHeader: string) {
  const sourceLower = `${fromHeader} ${subject} ${rawText.slice(0, 800)}`.toLowerCase();
  const source = sourceLower.includes("glassdoor")
    ? "Glassdoor"
    : sourceLower.includes("wellfound") || sourceLower.includes("angel.co")
      ? "Wellfound"
      : sourceLower.includes("linkedin")
        ? "LinkedIn Alert"
        : "Newsletter";

  const domainMatches = [...rawText.matchAll(/https?:\/\/(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/gi)]
    .map((m) => m[1].toLowerCase())
    .filter((d) => !KNOWN_AGGREGATORS.some((agg) => d.includes(agg)));

  const domain = domainMatches[0] || "";
  const urlMatch = rawText.match(/https?:\/\/[^\s<>"']+/i)?.[0] || (domain ? `https://${domain}` : "");

  return {
    source,
    domain,
    jobTitle: subject.replace(/^(Fwd|Fw|Re):\s*/i, "").trim().slice(0, 120) || "Engineering Opportunity",
    opportunityUrl: urlMatch,
  };
}

export default {
  async fetch(_req: Request, env: Env): Promise<Response> {
    return new Response(
      JSON.stringify({
        ok: true,
        worker: "commonground-email-router",
        routePattern: "jobs-<token>@inbox.commonground.in",
        bindings: {
          d1: Boolean(env.DB),
          queue: Boolean(env.ENRICH_QUEUE),
        },
        privacyPolicy: "DPDP data minimisation: extracts structured metadata and discards raw body",
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  },

  async email(message: ForwardedMessage, env: Env): Promise<void> {
    // Buffer single-use raw stream immediately
    const rawBuffer = await new Response(message.raw).arrayBuffer();
    const rawText = new TextDecoder("utf-8", { fatal: false }).decode(rawBuffer);
    const subject = message.headers.get("subject") || "Forwarded Opportunity";
    const receivedAt = new Date().toISOString();

    const parsed = extractOpportunityMetadata(rawText, subject, message.from);

    if (!parsed.domain) {
      // Nothing actionable; discard raw content per DPDP data minimisation
      return;
    }

    const oppId = `opp-${crypto.randomUUID().slice(0, 12)}`;
    const companyGuess = parsed.domain.split(".")[0];
    const companyTitle = companyGuess.charAt(0).toUpperCase() + companyGuess.slice(1);

    await env.DB.prepare(
      `INSERT INTO opportunities (
        id, user_id, source, company_name, domain, job_title, location,
        opportunity_url, classification, received_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        oppId,
        message.to,
        parsed.source,
        companyTitle,
        parsed.domain,
        parsed.jobTitle,
        "India",
        parsed.opportunityUrl,
        "Startup",
        receivedAt,
        receivedAt
      )
      .run();

    await env.DB.prepare(
      `INSERT INTO audit_logs (id, actor, action, target, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        `aud-${crypto.randomUUID().slice(0, 10)}`,
        "cloudflare-email-worker",
        "opportunity_ingested",
        parsed.domain,
        `Extracted from ${parsed.source}; raw email body discarded cleanly.`,
        receivedAt
      )
      .run();

    if (env.ENRICH_QUEUE) {
      await env.ENRICH_QUEUE.send({
        type: "enrich_company_domain",
        domain: parsed.domain,
        opportunityId: oppId,
      });
    }
  },
};
