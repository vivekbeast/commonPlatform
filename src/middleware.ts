import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const IS_DEV = process.env.NODE_ENV !== "production";

export function middleware(req: NextRequest) {
  // CSRF: a state-changing API call must come from this site. Browsers always send
  // Origin on cross-site POSTs, so a mismatch means another site is trying to use the
  // visitor's session cookie. (SameSite=Lax cookies are the first line of defence.)
  if (req.nextUrl.pathname.startsWith("/api/") && UNSAFE_METHODS.has(req.method)) {
    // Second layer: modern browsers label every request with Sec-Fetch-Site.
    if (req.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    }
    const origin = req.headers.get("origin");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        // malformed Origin is treated as foreign
      }
      const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
      if (originHost !== host) {
        return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
      }
    }
  }

  const res = NextResponse.next();
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  // Google sign-in is a full-page redirect (no popup), so the strict opener policy is safe.
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  const https = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  if (https) {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (req.nextUrl.pathname.startsWith("/api/")) {
    res.headers.set("Cache-Control", "no-store");
  }
  res.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      // Next inlines its bootstrap scripts, so 'unsafe-inline' stays; eval is only needed by the dev server.
      `script-src 'self' 'unsafe-inline'${IS_DEV ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com",
      "font-src 'self' data: https://fonts.gstatic.com https://cdn.fontshare.com https://api.fontshare.com",
      // No external images are used; Google avatars aren't rendered.
      "img-src 'self' data: blob:",
      "worker-src 'self' blob:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "form-action 'self' https://accounts.google.com",
      "base-uri 'self'",
      "object-src 'none'",
      ...(https ? ["upgrade-insecure-requests"] : []),
    ].join("; ")
  );
  return res;
}

export const config = {
  // Static chunks get their headers from public/_headers; everything else (pages, API, icons) runs here.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
