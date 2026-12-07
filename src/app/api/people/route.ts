import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getCandidateProfile, listAllFounders } from "@/lib/db";
import { listVerifications } from "@/lib/email-verification";
import { maskFounder } from "@/lib/mask";
import { rankFounders } from "@/lib/matching-engine";
import { checkRateLimit } from "@/lib/security";
import { FounderProfile, PeoplePage, RankedFounder } from "@/types/outreach";

/**
 * People, ranked for the signed-in user, served one page at a time.
 *
 * Ranking happens here (not in the browser), so the client never downloads the whole
 * founder database: it gets 20 masked rows plus summary counts. Two modes:
 *   GET /api/people?page=1&pageSize=20&q=&sector=&city=&stage=&best=1   paged list
 *   GET /api/people?ids=a,b,c                                            specific founders (max 100)
 */

const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(50).default(20),
  q: z.string().max(80).default(""),
  sector: z.string().max(40).default(""),
  city: z.string().max(40).default(""),
  stage: z.string().max(20).default(""),
  best: z.enum(["0", "1"]).default("0"),
});

// Founders are global data, so one short-lived cache per worker isolate saves a full DB read per page.
const CACHE_MS = 60_000;
let cache: { at: number; founders: FounderProfile[] } | null = null;

async function foundersWithVerification(): Promise<FounderProfile[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.founders;
  const [founders, verifications] = await Promise.all([listAllFounders(), listVerifications().catch(() => new Map())]);
  const merged = founders.map((f) => {
    const v = verifications.get(f.id);
    return v ? { ...f, verification: { status: v.status, detail: v.detail, method: v.method, checkedAt: v.checkedAt } } : f;
  });
  cache = { at: Date.now(), founders: merged };
  return merged;
}

const has = (f: RankedFounder, key: string, min: number) => f.match.factors.some((x) => x.key === key && x.score >= min);

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const rl = await checkRateLimit(`people:${auth.user.id}`, 120, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  const profile = await getCandidateProfile(auth.user.id);
  if (!profile) return NextResponse.json({ error: "Add your profile first." }, { status: 409 });

  const ranked = rankFounders(profile, await foundersWithVerification()).map((f, i) => ({ ...f, rank: i + 1 }));
  const sp = req.nextUrl.searchParams;

  // Mode 2: specific founders by id (drafts, schedule, tracker)
  const ids = sp.get("ids");
  if (ids !== null) {
    const wanted = new Set(ids.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100));
    return NextResponse.json({ items: ranked.filter((f) => wanted.has(f.id)).map(maskFounder) });
  }

  // Mode 1: paged list
  const parsed = listQuery.safeParse(Object.fromEntries(sp));
  if (!parsed.success) return NextResponse.json({ error: "Invalid query." }, { status: 400 });
  const { page, pageSize, q, sector, city, stage, best } = parsed.data;

  const needle = q.trim().toLowerCase();
  const filtered = ranked.filter((f) => {
    if (sector && f.sector !== sector) return false;
    if (city && f.city !== city) return false;
    if (stage && f.stage !== stage) return false;
    if (best === "1" && !(has(f, "role", 18) || has(f, "background", 10))) return false;
    if (!needle) return true;
    return [f.name, f.startupName, f.role, f.city, f.sector, ...f.education, ...f.pastCompanies]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const body: PeoplePage = {
    items: filtered.slice((current - 1) * pageSize, current * pageSize).map(maskFounder),
    page: current,
    pageSize,
    total: filtered.length,
    pageCount,
    summary: {
      ranked: ranked.length,
      startups: new Set(ranked.map((f) => f.startupId)).size,
      role: ranked.filter((f) => has(f, "role", 18)).length,
      stack: ranked.filter((f) => has(f, "stack", 1)).length,
      shared: ranked.filter((f) => has(f, "background", 10)).length,
    },
    facets: {
      cities: [...new Set(ranked.map((f) => f.city))].sort(),
      stages: ["Seed", "Series A", "Series B", "Series C", "Growth"].filter((s) => ranked.some((f) => f.stage === s)),
    },
  };
  return NextResponse.json(body);
}
