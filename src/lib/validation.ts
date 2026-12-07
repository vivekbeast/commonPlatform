import { z } from "zod";

/**
 * Request-body schemas shared by API routes. Every list and string has a hard cap, so a
 * signed-in user can't store megabytes of JSON or make ranking slow with huge arrays.
 * Unknown keys are dropped (zod's default), which blocks mass-assignment of extra fields.
 */

// Reasonable overflow is trimmed (a long project line shouldn't make autosave fail);
// only absurd payloads (10x the cap) are rejected outright.
const text = (max: number) =>
  z
    .string()
    .max(max * 10)
    .default("")
    .transform((v) => v.trim().slice(0, max));
const list = (maxItems: number, maxLen: number) =>
  z
    .array(z.string().max(maxLen * 10))
    .max(maxItems * 10)
    .default([])
    .transform((xs) =>
      xs
        .map((x) => x.trim().slice(0, maxLen))
        .filter(Boolean)
        .slice(0, maxItems)
    );

const SECTORS = ["AI & Agents", "DevTools & Infra", "Fintech", "B2B SaaS", "DeepTech & Climate", "Consumer & Health"] as const;

/** Only http(s) links; a bare "github.com/me" gets https:// added. Anything else (javascript:, data:) is refused. */
export const portfolioUrl = z
  .string()
  .trim()
  .max(300)
  .default("")
  .transform((v) => (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) ? `https://${v}` : v))
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Portfolio link must be an http(s) URL.");

export const userBackgroundSchema = z.object({
  fullName: text(120),
  email: text(254),
  currentRole: text(120),
  targetRole: text(120),
  preferredCity: text(60),
  preferredSectors: z
    .array(z.string().max(60))
    .max(30)
    .default([])
    .transform((xs) => [...new Set(xs)].filter((x): x is (typeof SECTORS)[number] => (SECTORS as readonly string[]).includes(x))),
  education: list(20, 160),
  pastCompanies: list(30, 120),
  skills: list(80, 60),
  interests: list(30, 80),
  projects: list(20, 400),
  whyStartups: text(1000),
  portfolioUrl: portfolioUrl.optional(),
  rawCvText: z.string().max(60_000).default("").transform((v) => v.slice(0, 20_000)),
  extractedAt: z.string().max(40).optional(),
  extractionMethod: z.string().max(120).optional(),
});

const OUTREACH_STATUS = ["Drafted", "Test Sent", "Sent", "Replied", "Meeting", "No reply", "Awaiting Reply", "Follow-up Due"] as const;
const DELIVERY_MODE = ["resend-api", "custom-smtp", "mail-client", "not-sent", "ethereal-smtp", "simulated-safe-outbox"] as const;
const isoDate = z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date.");

export const outreachRecordSchema = z.object({
  id: z.string().uuid(),
  founderId: z.string().min(1).max(80),
  founderName: z.string().max(120),
  founderRole: z.string().max(120),
  startupName: z.string().max(120),
  domain: z.string().max(120),
  safeTargetEmail: z.string().max(254),
  testRecipientEmail: z.string().max(254),
  subject: z.string().max(200),
  body: z.string().max(5000),
  matchScore: z.number().min(0).max(100),
  reasons: z.array(z.string().max(120)).max(10),
  status: z.enum(OUTREACH_STATUS),
  sentAt: isoDate,
  updatedAt: isoDate,
  deliveryMode: z.enum(DELIVERY_MODE),
  previewUrl: z.string().url().max(500).optional(),
  notes: z.string().max(2000).default(""),
});

/** The only fields a tracker edit may change. */
export const outreachPatchSchema = z.object({
  id: z.string().min(1).max(80),
  patch: z
    .object({
      status: z.enum(OUTREACH_STATUS).optional(),
      notes: z.string().max(2000).optional(),
      subject: z.string().max(200).optional(),
      body: z.string().max(5000).optional(),
      updatedAt: isoDate.optional(),
    })
    .strict(),
});
