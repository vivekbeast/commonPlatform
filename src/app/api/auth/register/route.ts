import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "@/lib/auth";
import { startSession } from "@/lib/sessions";
import { createUserAccount, findUserByEmail } from "@/lib/db";
import { checkRateLimit, getClientIp, verifyTurnstileToken } from "@/lib/security";

const COMMON_PASSWORDS = new Set([
  "password1", "password123", "12345678a", "qwerty123", "abc12345", "iloveyou1",
  "welcome1", "admin123", "letmein1", "passw0rd", "india123", "test1234",
]);

const registerSchema = z.object({
  fullName: z.string().min(2, "Enter your full name.").max(80),
  email: z.string().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(128)
    .refine((p) => /[a-z]/i.test(p) && /\d/.test(p), "Use at least one letter and one number.")
    .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), "That password is too common."),
  turnstileToken: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`register:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many signup attempts. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const turnstile = await verifyTurnstileToken({
      token: parsed.data.turnstileToken,
      expectedAction: "register",
      remoteIp: ip,
    });
    if (!turnstile.ok) {
      return NextResponse.json(
        { error: turnstile.reason || "Turnstile verification failed." },
        { status: 403 }
      );
    }

    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      return NextResponse.json(
        { error: "An account already exists with that email address." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await createUserAccount({
      email: parsed.data.email,
      fullName: parsed.data.fullName,
      passwordHash,
    });

    const res = NextResponse.json({ user }, { status: 201 });
    await startSession(req, res, user.id);
    return res;
  } catch (err) {
    console.error("Registration failed:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
