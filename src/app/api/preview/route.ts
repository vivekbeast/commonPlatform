import { NextRequest, NextResponse } from "next/server";
import { listAllFounders } from "@/lib/db";
import { rankFounders } from "@/lib/matching-engine";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { userBackgroundSchema } from "@/lib/validation";
import { UserBackground } from "@/types/outreach";

/**
 * Public, no sign-in. Returns only what a visitor needs to see before signing up:
 * GET  -> counts + startup names for the landing page (no people, no emails).
 * POST -> for a parsed profile, how many founders share something with them and the
 *         top three startups (no people, no emails). The full list unlocks after sign-in.
 */
export async function GET() {
  const founders = await listAllFounders();
  return NextResponse.json({
    founderCount: founders.length,
    startupCount: new Set(founders.map((f) => f.startupId)).size,
    startups: [...new Set(founders.map((f) => f.startupName))],
  });
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(`preview:${getClientIp(req)}`, 20, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  try {
    const parsed = userBackgroundSchema.safeParse(((await req.json().catch(() => ({}))) as { profile?: unknown }).profile);
    if (!parsed.success) return NextResponse.json({ error: "Missing profile." }, { status: 400 });
    const profile: UserBackground = parsed.data;
    const ranked = rankFounders(profile, await listAllFounders());
    const has = (f: (typeof ranked)[number], key: string, min: number) =>
      f.match.factors.some((x) => x.key === key && x.score >= min);
    return NextResponse.json({
      founderCount: ranked.length,
      startupCount: new Set(ranked.map((f) => f.startupId)).size,
      // a "strong fit": hires for your role AND uses at least two of your skills
      strongCount: ranked.filter((f) => has(f, "role", 18) && has(f, "stack", 14)).length,
      roleCount: ranked.filter((f) => has(f, "role", 18)).length,
      sharedCount: ranked.filter((f) => has(f, "background", 10)).length,
      top: ranked.slice(0, 3).map((f) => ({
        sector: f.sector,
        connection: f.match.why[0] ?? null,
        score: f.match.totalScore,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Could not rank right now." }, { status: 500 });
  }
}
