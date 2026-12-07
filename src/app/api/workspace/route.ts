import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getCandidateProfile, listOutreachRecords, saveCandidateProfile } from "@/lib/db";
import { checkRateLimit } from "@/lib/security";
import { userBackgroundSchema } from "@/lib/validation";

/** The signed-in user, their profile and tracker. Founders are paged separately via /api/people. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  try {
    const [profile, outreachLog] = await Promise.all([
      getCandidateProfile(auth.user.id),
      listOutreachRecords(auth.user.id),
    ]);
    // Founders are no longer sent in bulk: People pages them from /api/people.
    return NextResponse.json({ user: auth.user, profile, outreachLog });
  } catch (err) {
    console.error("Workspace read failed:", err);
    return NextResponse.json({ error: "Failed to load workspace." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  try {
    if (!(await checkRateLimit(`profile:${auth.user.id}`, 60, 60_000)).allowed) {
      return NextResponse.json({ error: "Too many saves. Try again in a minute." }, { status: 429 });
    }
    const body = (await req.json().catch(() => ({}))) as { profile?: unknown };
    const parsed = userBackgroundSchema.safeParse(body.profile);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json({ error: `Invalid profile: ${issue?.path.join(".") || "body"} ${issue?.message || ""}`.trim() }, { status: 400 });
    }
    const profile = parsed.data;
    const saved = await saveCandidateProfile(profile, auth.user.id);
    return NextResponse.json({ profile: saved });
  } catch (err) {
    console.error("Workspace save failed:", err);
    return NextResponse.json({ error: "Failed to save profile." }, { status: 500 });
  }
}
