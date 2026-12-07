import { NextRequest, NextResponse } from "next/server";
import { OAUTH_COOKIE_NAME, signHmacJson, toBase64Url } from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-env";
import { checkRateLimit, getClientIp } from "@/lib/security";

interface GoogleOAuthCookiePayload extends Record<string, unknown> {
  state: string;
  codeVerifier: string;
  redirectUri: string;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`google-start:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many Google OAuth requests. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const clientId = await getRuntimeEnv("GOOGLE_CLIENT_ID");
  const clientSecret = await getRuntimeEnv("GOOGLE_CLIENT_SECRET");
  const origin = req.nextUrl.origin;
  const redirectUri = `${origin}/api/auth/google/callback`;

  if (!clientId || !clientSecret) {
    if (req.headers.get("accept")?.includes("application/json")) {
      return NextResponse.json(
        {
          configured: false,
          error: "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured yet.",
          redirectUri,
        },
        { status: 400 }
      );
    }
    return NextResponse.redirect(new URL("/?auth_error=google_not_configured", origin));
  }

  const stateBytes = new Uint8Array(24);
  const verifierBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(stateBytes);
  globalThis.crypto.getRandomValues(verifierBytes);

  const state = toBase64Url(stateBytes);
  const codeVerifier = toBase64Url(verifierBytes);
  const challengeDigest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = toBase64Url(new Uint8Array(challengeDigest));

  const signedState = await signHmacJson<GoogleOAuthCookiePayload>(
    { state, codeVerifier, redirectUri },
    600
  );

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_COOKIE_NAME, signedState, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https",
    maxAge: 600,
  });
  return res;
}
