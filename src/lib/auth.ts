import { NextRequest, NextResponse } from "next/server";
import { getUserFromSession } from "@/lib/sessions";
import { getRuntimeEnv, isWorkersRuntime } from "@/lib/cf-env";
import { AuthenticatedUser } from "@/types/outreach";


declare global {
  var __cgDevFallbackHmacKey: Uint8Array | undefined;
}

async function getSecretBytes(): Promise<Uint8Array> {
  const configured = await getRuntimeEnv("SESSION_SECRET");
  if (configured && configured.length >= 16) {
    return new TextEncoder().encode(configured);
  }
  if (isWorkersRuntime()) {
    throw new Error("SESSION_SECRET is missing in Cloudflare Workers runtime.");
  }
  if (!globalThis.__cgDevFallbackHmacKey) {
    const buf = new Uint8Array(32);
    globalThis.crypto.getRandomValues(buf);
    globalThis.__cgDevFallbackHmacKey = buf;
  }
  return globalThis.__cgDevFallbackHmacKey;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Short-lived cookie holding the signed OAuth state + PKCE verifier during Google sign-in. */
export const OAUTH_COOKIE_NAME = "cg_google_oauth";

export function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64u.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const encA = new TextEncoder().encode(a);
  const encB = new TextEncoder().encode(b);
  return timingSafeEqualBytes(encA, encB);
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$100000$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!Number.isFinite(iterations) || iterations < 10000) return false;

  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derived), expected);
}

/** Signs an arbitrary JSON object with HMAC-SHA256 and an explicit expiration timestamp. */
export async function signHmacJson<T extends Record<string, unknown>>(
  data: T,
  ttlSeconds: number
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = { ...data, iat: now, exp: now + ttlSeconds };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const rawSecret = await getSecretBytes();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    rawSecret as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encodedPayload)
  );
  return `${encodedPayload}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyHmacJson<T extends Record<string, unknown>>(
  token: string
): Promise<(T & { exp: number }) | null> {
  try {
    const [encodedPayload, encodedSig] = token.split(".");
    if (!encodedPayload || !encodedSig) return null;

    const key = await globalThis.crypto.subtle.importKey(
      "raw",
      (await getSecretBytes()) as BufferSource,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const sigBytes = fromBase64Url(encodedSig);
    const ok = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes as BufferSource,
      new TextEncoder().encode(encodedPayload)
    );
    if (!ok) return null;

    const payload = JSON.parse(
      new TextDecoder().decode(fromBase64Url(encodedPayload))
    ) as T & { exp?: number };
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp < now) return null;
    return payload as T & { exp: number };
  } catch {
    return null;
  }
}


/**
 * The signed-in user for this request, from the server-side session store (see sessions.ts).
 * There is no guest mode: every API that reads or writes personal data calls requireUser().
 */
export async function getSessionUser(req: NextRequest): Promise<AuthenticatedUser | null> {
  return await getUserFromSession(req);
}

export async function requireUser(
  req: NextRequest
): Promise<{ user: AuthenticatedUser; error?: never } | { user?: never; error: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return { error: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  }
  return { user };
}
