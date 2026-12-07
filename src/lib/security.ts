import { NextRequest } from "next/server";
import { getCloudflareBindings, getRuntimeEnv } from "@/lib/cf-env";

interface Bucket {
  count: number;
  resetAt: number;
}

declare global {
  var __cgRateLimitBuckets: Map<string, Bucket> | undefined;
}

function getBuckets(): Map<string, Bucket> {
  if (!globalThis.__cgRateLimitBuckets) {
    globalThis.__cgRateLimitBuckets = new Map<string, Bucket>();
  }
  return globalThis.__cgRateLimitBuckets;
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1"
  );
}

/**
 * Enforces sliding-window rate limits via Cloudflare Workers KV in production
 * and falls back cleanly to in-memory buckets in local Node development.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const cfEnv = await getCloudflareBindings();
  const now = Date.now();

  if (cfEnv?.KV) {
    const windowBucket = Math.floor(now / windowMs);
    const kvKey = `rl:${key}:${windowBucket}`;
    try {
      const currentRaw = await cfEnv.KV.get(kvKey);
      const count = currentRaw ? Number(currentRaw) : 0;
      if (count >= maxRequests) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil(((windowBucket + 1) * windowMs - now) / 1000)
        );
        return { allowed: false, retryAfterSec };
      }
      const ttl = Math.max(60, Math.ceil(windowMs / 1000) + 10);
      await cfEnv.KV.put(kvKey, String(count + 1), { expirationTtl: ttl });
      return { allowed: true, retryAfterSec: 0 };
    } catch {
      // Fallback safely if KV quota exceeded
    }
  }

  const buckets = getBuckets();
  if (buckets.size > 500) {
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt < now) buckets.delete(k);
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export async function verifyTurnstileToken(params: {
  token?: string;
  expectedAction?: string;
  remoteIp?: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const secret = await getRuntimeEnv("TURNSTILE_SECRET");
  if (!secret) {
    return { ok: true };
  }

  const { token, expectedAction, remoteIp } = params;
  if (!token || typeof token !== "string" || token.length > 2048) {
    return { ok: false, reason: "Missing Cloudflare Turnstile verification token." };
  }

  const allowedHostsRaw = (await getRuntimeEnv("TURNSTILE_HOSTNAMES")) || "";
  const allowedHosts = allowedHostsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const form = new URLSearchParams({ secret, response: token });
    if (remoteIp) form.set("remoteip", remoteIp);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(8000),
      body: form,
    });
    if (!res.ok) {
      return { ok: false, reason: "Turnstile verification service error." };
    }
    const result = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };

    if (!result.success) {
      return { ok: false, reason: "Cloudflare Turnstile challenge rejected." };
    }
    if (expectedAction && result.action && result.action !== expectedAction) {
      return { ok: false, reason: "Turnstile token action mismatch." };
    }
    if (allowedHosts.length > 0 && result.hostname && !allowedHosts.includes(result.hostname)) {
      return { ok: false, reason: "Turnstile hostname mismatch." };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "Unable to validate Turnstile token." };
  }
}
