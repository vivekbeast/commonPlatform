import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { verifierMethod, verifyFounderEmail } from "@/lib/email-verification";
import { checkRateLimit } from "@/lib/security";

const schema = z.object({ founderId: z.string().min(1).max(120) });

/** GET: which verifier is connected. POST { founderId }: run the full check for one founder now. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  return NextResponse.json({ method: await verifierMethod() });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  // Paid verifiers cost credits per check, so keep this tight per user.
  const rl = await checkRateLimit(`verify:${auth.user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: `Give it ${rl.retryAfterSec}s before the next check.` }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Missing founder." }, { status: 400 });
  const result = await verifyFounderEmail(parsed.data.founderId);
  if (!result) return NextResponse.json({ error: "Founder not found." }, { status: 404 });
  // Never return the full address here: the client keeps the masked one.
  const { email: _email, ...safe } = result;
  return NextResponse.json({ verification: safe });
}
