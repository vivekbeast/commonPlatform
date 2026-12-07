import verification from "@/data/email-verification.json";
import { FounderProfile } from "@/types/outreach";

export type ContactEvidenceLevel = "verified" | "risky" | "invalid" | "seen" | "format-confirmed" | "guess";

interface VerificationResult {
  email: string;
  status: "verified" | "risky" | "invalid" | "unknown";
  detail: string;
  method: string;
}

const RESULTS = (verification as { results?: Record<string, VerificationResult> }).results ?? {};

export interface ContactEvidence {
  level: ContactEvidenceLevel;
  /** Short label for a chip. */
  label: string;
  /** One honest sentence about what we actually know. */
  explanation: string;
}

/**
 * What we actually know about a founder's address, based on the evidence recorded
 * by scripts/discover-emails.mjs. Nothing here claims the mailbox was verified,
 * because no mailbox (SMTP) check was run.
 */
export function describeContactEvidence(founder: FounderProfile): ContactEvidence {
  // A real mailbox check outranks every softer signal: the live D1 result first
  // (/api/verify-email or the edge cron), then the offline script's file.
  const checked = founder.verification ?? RESULTS[founder.id];
  if (checked?.status === "verified") {
    return { level: "verified", label: "Verified", explanation: `Mailbox check passed. ${checked.detail}.` };
  }
  if (checked?.status === "risky") {
    return {
      level: "risky",
      label: "Catch-all",
      explanation: `${founder.domain} accepts every address, so this one can't be confirmed. ${checked.detail}.`,
    };
  }
  if (checked?.status === "invalid") {
    return { level: "invalid", label: "Bounces", explanation: `Don't use this address. ${checked.detail}.` };
  }

  const note = `${founder.sourceNote} ${founder.verificationMethod}`.toLowerCase();

  if (note.includes("gravatar")) {
    return {
      level: "seen",
      label: "Seen in public",
      explanation:
        "This exact address has a public Gravatar profile, so it has existed. Not checked with the mail server.",
    };
  }
  if (/npm|openpgp|pgp|corporate format|commit/.test(note)) {
    return {
      level: "format-confirmed",
      label: "Format confirmed",
      explanation: `Other people at ${founder.domain} publicly use the ${founder.inferredEmailPattern.split("@")[0]}@ format (npm, PGP or GitHub records). This address follows it.`,
    };
  }
  return {
    level: "guess",
    label: "Best guess",
    explanation: `Built from the most common startup format (${founder.inferredEmailPattern}). The domain receives mail, but this address is unconfirmed.`,
  };
}

/** The one line users see about an address: what we know, nothing more. */
export function contactStatusLine(level: ContactEvidenceLevel): string {
  if (level === "verified") return "The mail server confirmed this address.";
  if (level === "risky") return "This domain accepts every address, so this one can't be confirmed.";
  if (level === "invalid") return "This address bounces. Don't use it.";
  return "The domain receives mail, but this address is unconfirmed.";
}
