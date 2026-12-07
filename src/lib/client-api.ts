"use client";

/** Fired when the server says the session is gone (signed in elsewhere, expired, signed out everywhere). */
export const SESSION_ENDED_EVENT = "cg:session-ended";

/** Same-origin fetch with JSON body support. The session cookie rides along automatically. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(path, { ...init, headers, credentials: "same-origin" });
  if (res.status === 401 && !path.startsWith("/api/auth/") && typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
  }
  return res;
}

/** Per-account browser storage for in-progress drafts (they don't need to hit the server). */
export function loadLocal<T>(key: string, userId: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`cg_${key}_${userId}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveLocal(key: string, userId: string, value: unknown) {
  try {
    localStorage.setItem(`cg_${key}_${userId}`, JSON.stringify(value));
  } catch {
    // storage blocked or full: drafts just won't survive a reload
  }
}

/** Resume parsed before sign-up waits here until the account exists. */
const PENDING_KEY = "cg_pending_profile";
export function stashPendingProfile(profile: unknown) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}
export function takePendingProfile<T>(): T | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
