import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getFounderById, listAllFounders } from "@/lib/db";
import { sendMail, testCopy } from "@/lib/mailer";
import { checkRateLimit } from "@/lib/security";

const MAX_PDF_BASE64 = Math.ceil((5 * 1024 * 1024 * 4) / 3); // 5 MB file

const schema = z.object({
  founderId: z.string().min(1),
  subject: z.string().min(2).max(200),
  body: z.string().min(10).max(5000),
  attachment: z
    .object({
      filename: z.string().regex(/\.pdf$/i, "Only PDF attachments."),
      content: z.string().max(MAX_PDF_BASE64, "CV must be under 5 MB.").regex(/^[A-Za-z0-9+/=]+$/),
    })
    .optional(),
});

/**
 * Sends a test copy of a draft to the signed-in user's OWN inbox.
 * The assignment forbids emailing founders, so the recipient is never taken from the
 * request or the editable profile: it is always the account's sign-in email, and any
 * address on a startup domain is refused. A daily cap stops the endpoint being used as a relay.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const rl = await checkRateLimit(`send-test:${auth.user.id}`, 6, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: `Easy there. Try again in ${rl.retryAfterSec}s.` }, { status: 429 });
  }
  const daily = await checkRateLimit(`send-test-day:${auth.user.id}`, 30, 24 * 60 * 60_000);
  if (!daily.allowed) {
    return NextResponse.json({ error: "That's 30 test sends today. More tomorrow." }, { status: 429 });
  }

  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid request." }, { status: 400 });
    }
    const { founderId, subject, body, attachment } = parsed.data;
    if (attachment && !atob(attachment.content.slice(0, 8)).startsWith("%PDF")) {
      return NextResponse.json({ error: "That attachment isn't a PDF." }, { status: 400 });
    }

    const to = auth.user.email.trim().toLowerCase();
    const startupDomains = new Set((await listAllFounders()).map((f) => f.domain.toLowerCase()));
    if (startupDomains.has(to.split("@")[1] || "")) {
      return NextResponse.json({ error: "Test sends only go to your own inbox, not a startup's." }, { status: 403 });
    }

    const founder = await getFounderById(founderId);
    const result = await sendMail({
      to,
      subject: `[Test] ${subject}`,
      text: testCopy(founder?.name ?? "the founder", founder?.startupName ?? "the startup", body),
      attachment,
    });

    if (result.delivered) {
      return NextResponse.json({ delivered: true, deliveryMode: result.mode, to, sentAt: new Date().toISOString() });
    }
    if (result.reason === "no-mail-service") {
      return NextResponse.json({ delivered: false, reason: "no-mail-service", to });
    }
    return NextResponse.json({ delivered: false, error: "The email service refused it. Try Gmail instead." }, { status: 502 });
  } catch (err) {
    console.error("Test send error:", err);
    return NextResponse.json({ error: "Something went wrong sending the test." }, { status: 500 });
  }
}
