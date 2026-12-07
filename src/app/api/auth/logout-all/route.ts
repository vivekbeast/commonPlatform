import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { clearSessionCookie, signOutEverywhere } from "@/lib/sessions";

/** Ends every session for this account (all browsers and devices). */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  await signOutEverywhere(auth.user.id);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
