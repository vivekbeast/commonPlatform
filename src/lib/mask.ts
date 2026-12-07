import { FounderProfile } from "@/types/outreach";

/** "karan@composio.dev" -> "k••••@composio.dev". The domain stays visible: it's public anyway. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "•••";
  return `${local[0]}${"•".repeat(Math.max(3, Math.min(6, local.length - 1)))}@${domain}`;
}

/**
 * What the browser gets for the People list. Full addresses never ship in bulk,
 * which keeps the database from being scraped through the API.
 */
export function maskFounder<T extends FounderProfile>(f: T): T {
  return { ...f, safeDemoEmail: maskEmail(f.safeDemoEmail), emailMasked: true };
}
