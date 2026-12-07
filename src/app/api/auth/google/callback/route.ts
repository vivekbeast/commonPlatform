import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqualStrings, verifyHmacJson } from "@/lib/auth";
import { startSession } from "@/lib/sessions";
import { OAUTH_COOKIE_NAME } from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-env";
import { upsertGoogleUser } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/security";

interface GoogleOAuthCookiePayload extends Record<string, unknown> {
  state: string;
  codeVerifier: string;
  redirectUri: string;
}

function redirectWithClearedOAuth(req: NextRequest, query: string): NextResponse {
  const res = NextResponse.redirect(new URL(`/${query}`, req.nextUrl.origin));
  res.cookies.set(OAUTH_COOKIE_NAME, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`google-cb:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return redirectWithClearedOAuth(req, "?auth_error=rate_limited");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithClearedOAuth(req, "?auth_error=google_denied");
  }

  const code = req.nextUrl.searchParams.get("code") || "";
  const returnedState = req.nextUrl.searchParams.get("state") || "";
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value || "";

  if (!code || !returnedState || !cookieRaw) {
    return redirectWithClearedOAuth(req, "?auth_error=google_state_invalid");
  }

  const saved = await verifyHmacJson<GoogleOAuthCookiePayload>(cookieRaw);
  if (!saved?.state || !saved?.codeVerifier || !timingSafeEqualStrings(returnedState, saved.state)) {
    return redirectWithClearedOAuth(req, "?auth_error=google_state_invalid");
  }

  const clientId = await getRuntimeEnv("GOOGLE_CLIENT_ID");
  const clientSecret = await getRuntimeEnv("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    return redirectWithClearedOAuth(req, "?auth_error=google_not_configured");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: saved.redirectUri,
        grant_type: "authorization_code",
        code_verifier: saved.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithClearedOAuth(req, "?auth_error=google_token_exchange_failed");
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return redirectWithClearedOAuth(req, "?auth_error=google_token_exchange_failed");
    }

    const userInfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userInfoRes.ok) {
      return redirectWithClearedOAuth(req, "?auth_error=google_profile_failed");
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      return redirectWithClearedOAuth(req, "?auth_error=google_email_unverified");
    }

    const user = await upsertGoogleUser({
      email: profile.email,
      fullName: profile.name || profile.email.split("@")[0],
      googleSub: profile.sub,
      avatarUrl: profile.picture,
    });

    const res = redirectWithClearedOAuth(req, "?auth=google");
    await startSession(req, res, user.id);
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return redirectWithClearedOAuth(req, "?auth_error=google_callback_error");
  }
}
