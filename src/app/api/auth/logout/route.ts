import { NextRequest, NextResponse } from "next/server";
import { endSession } from "@/lib/sessions";

/** Deletes the session on the server (not just the cookie), so a copied cookie stops working too. */
export async function POST(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  await endSession(req, res);
  return res;
}
