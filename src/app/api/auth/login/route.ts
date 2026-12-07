import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { startSession } from "@/lib/sessions";
import { findUserByEmail, recordAuditLog } from "@/lib/db";
import { checkRateLimit, getClientIp, verifyTurnstileToken } from "@/lib/security";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(128),
  turnstileToken: z.string().optional(),
});

// A real PBKDF2 hash to check against when the email has no password, so a wrong email
// takes as long as a wrong password (response timing doesn't reveal who has an account).
let dummyHash: Promise<string> | null = null;

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`login:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login input." },
        { status: 400 }
      );
    }

    const turnstile = await verifyTurnstileToken({
      token: parsed.data.turnstileToken,
      expectedAction: "login",
      remoteIp: ip,
    });
    if (!turnstile.ok) {
      return NextResponse.json(
        { error: turnstile.reason || "Turnstile check failed." },
        { status: 403 }
      );
    }

    // Per-account limit as well as per-IP, so one account can't be guessed from many IPs.
    const emailKey = parsed.data.email.trim().toLowerCase();
    const acct = await checkRateLimit(`login-acct:${emailKey}`, 20, 15 * 60_000);
    if (!acct.allowed) {
      return NextResponse.json(
        { error: `Too many attempts for this account. Retry in ${Math.ceil(acct.retryAfterSec / 60)} min.` },
        { status: 429, headers: { "Retry-After": String(acct.retryAfterSec) } }
      );
    }

    const userRecord = await findUserByEmail(parsed.data.email);
    const hasPassword = Boolean(userRecord?.passwordHash.startsWith("pbkdf2_sha256$"));
    const passwordOk = hasPassword
      ? await verifyPassword(parsed.data.password, userRecord!.passwordHash)
      : (await verifyPassword(parsed.data.password, await (dummyHash ??= hashPassword(crypto.randomUUID()))), false);

    if (!userRecord || !passwordOk) {
      return NextResponse.json(
        {
          error:
            "Wrong email or password.",
        },
        { status: 401 }
      );
    }

    const { passwordHash: _ph, ...user } = userRecord;
    await recordAuditLog(user.email, "user_login", user.id, "Signed in with password");
    const res = NextResponse.json({ user });
    await startSession(req, res, user.id);
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
