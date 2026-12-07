import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { inspectDomainDns } from "@/lib/dns-inspect";
import { checkRateLimit } from "@/lib/security";

/** DNS (MX/SPF/DMARC) facts for a startup domain. Signed-in only and rate-limited: it makes outbound lookups. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  if (!(await checkRateLimit(`dns:${auth.user.id}`, 30, 60_000)).allowed) {
    return NextResponse.json({ error: "Too many lookups. Try again in a minute." }, { status: 429 });
  }

  const domain = (req.nextUrl.searchParams.get("domain") || "").trim().toLowerCase();
  if (!domain || domain.length > 253 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    return NextResponse.json({ error: "Invalid domain." }, { status: 400 });
  }

  const result = await inspectDomainDns(domain);
  return NextResponse.json(result);
}
