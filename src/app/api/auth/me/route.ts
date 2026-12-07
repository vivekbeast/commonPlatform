import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-env";

export async function GET(req: NextRequest) {
  const [user, gId, gSecret] = await Promise.all([
    getSessionUser(req),
    getRuntimeEnv("GOOGLE_CLIENT_ID"),
    getRuntimeEnv("GOOGLE_CLIENT_SECRET"),
  ]);
  return NextResponse.json(
    { user, googleOAuthEnabled: Boolean(gId && gSecret) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
