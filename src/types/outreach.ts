export type StartupStage = "Seed" | "Series A" | "Series B" | "Series C" | "Growth";

export type StartupSector =
  | "AI & Agents"
  | "DevTools & Infra"
  | "Fintech"
  | "B2B SaaS"
  | "DeepTech & Climate"
  | "Consumer & Health";

export type EmailVerificationMethod =
  | "Public Pattern + MX Verified"
  | "GitHub / Public Page + MX"
  | "Pattern-Inferred (Catch-All MX)";

export type ContactCategory =
  | "Founder"
  | "HR / Talent"
  | "Hiring Manager"
  | "Careers / Contact";

export type ContactConfidenceStatus =
  | "Published"
  | "Verified"
  | "Gravatar"
  | "Pattern Proven"
  | "Inferred"
  | "Catch-All"
  | "Domain Valid"
  | "Invalid"
  | "Unknown";

export interface CompanyContactPoint {
  id: string;
  founderId: string;
  startupName: string;
  domain: string;
  name: string;
  title: string;
  category: ContactCategory;
  email: string;
  confidenceStatus: ContactConfidenceStatus;
  sourceLabel: string;
  sourceUrl: string;
  verifiedAt: string;
}

export interface OpportunitySignal {
  id: string;
  source: "Glassdoor" | "Wellfound" | "LinkedIn Alert" | "Newsletter" | "Direct .eml";
  companyName: string;
  domain: string;
  jobTitle: string;
  location: string;
  opportunityUrl: string;
  classification: "Startup" | "Established Company" | "Agency" | "Unknown";
  matchedFounderId?: string;
  receivedAt: string;
  createdAt: string;
}

export interface ContributorSubmission {
  id: string;
  contributorEmail: string;
  startupName: string;
  domain: string;
  founderName: string;
  founderRole: string;
  contactCategory: ContactCategory;
  contactEmail: string;
  evidenceUrl: string;
  cinNumber?: string;
  status: "accepted" | "pending" | "rejected";
  validationNotes: string;
  createdAt: string;
}

export interface ContributorReputation {
  totalSubmissions: number;
  acceptedCount: number;
  pendingCount: number;
  rejectedCount: number;
  accuracyRate: number;
  points: number;
  level: number;
  badge: string;
}

export interface SuppressionEntry {
  id: string;
  target: string;
  reason: "Opt-out Request" | "Hard Bounce" | "Invalid Pattern" | "User Flagged";
  createdAt: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: "member" | "moderator";
  authProvider: "password" | "google" | "cloudflare-access";
  avatarUrl?: string;
}

export interface DatabaseMeta {
  engine: "cloudflare-d1" | "sqlite (node:sqlite)" | "json-store";
  dbPath: string;
  totalFounders: number;
  customFounders: number;
  outreachCount: number;
  opportunitiesCount: number;
  contributionsCount: number;
  suppressionCount: number;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface FounderProfile {
  id: string;
  name: string;
  role: string;
  startupId: string;
  startupName: string;
  domain: string;
  website: string;
  city: string;
  stage: StartupStage;
  sector: StartupSector;
  teamSizeEstimate: string;
  oneLiner: string;
  whyWorkHere: string;
  recentMilestone: string;
  hiringFocus: string[];
  education: string[];
  normalizedSchools: string[];
  pastCompanies: string[];
  skillsAndDomains: string[];
  bio: string;
  inferredEmailPattern: string;
  safeDemoEmail: string;
  mxProvider: "Google Workspace" | "Microsoft 365" | "Zoho / Custom" | "Cloudflare / Routing";
  emailConfidence: "High" | "Medium (Catch-All)" | "Pattern Estimate";
  verificationMethod: EmailVerificationMethod;
  sourceUrl: string;
  sourceNote: string;
  /** Latest mailbox check (from /api/verify-email or the edge cron), if any. */
  verification?: {
    status: "verified" | "risky" | "invalid" | "unknown";
    detail: string;
    method: string;
    checkedAt: string;
  };
  /** True when safeDemoEmail has been masked for the client (e.g. "k•••@composio.dev"). */
  emailMasked?: boolean;
  isCustom?: boolean;
  ownerUserId?: string;
  sourceChannel?: "curated" | "inbox" | "contributor" | "manual";
  mcaStatus?: string;
}

export interface UserBackground {
  fullName: string;
  email: string;
  currentRole: string;
  targetRole: string;
  preferredCity: string;
  preferredSectors: StartupSector[];
  education: string[];
  pastCompanies: string[];
  skills: string[];
  interests: string[];
  projects: string[];
  whyStartups: string;
  /** Portfolio / GitHub / LinkedIn link used when "Include portfolio link" is on. */
  portfolioUrl?: string;
  rawCvText: string;
  extractedAt?: string;
  extractionMethod?: string;
}

export type CommonalityKind = "school" | "company" | "network" | "skills" | "sector" | "city";

/** A single, checkable thing the user and the founder share. Emails are built only from these. */
export interface Commonality {
  kind: CommonalityKind;
  /** Short label for tables and chips, e.g. "IIT Bombay", "Ex-Google", "TypeScript". */
  label: string;
  /** The user-side fact this rests on. */
  userFact: string;
  /** The founder/startup-side fact this rests on. */
  founderFact: string;
}

export type RelevanceKey = "role" | "stack" | "background" | "interest" | "stage" | "location";

export interface RelevanceFactor {
  key: RelevanceKey;
  label: string;
  score: number;
  max: number;
  /** One honest sentence about where this came from. */
  detail: string;
}

export interface MatchBreakdown {
  totalScore: number; // 0-100
  /** Ordered strongest-first. */
  commonalities: Commonality[];
  /** Why this founder is relevant to THIS user, one entry per factor, ordered by contribution. */
  factors: RelevanceFactor[];
  /** 2-3 short, plain reasons for the People table ("Hires for frontend", "Uses React, Next.js"). */
  why: string[];
  reasons: {
    label: string;
    detail: string;
    category: "education" | "company" | "skills" | "semantic" | "location";
  }[];
  sharedHighlights: string[];
}

export interface RankedFounder extends FounderProfile {
  match: MatchBreakdown;
  /** Position in the full ranking for this user (1 = best), independent of filters and paging. */
  rank?: number;
}

export interface PeoplePage {
  items: RankedFounder[];
  page: number;
  pageSize: number;
  /** Rows matching the current filters. */
  total: number;
  pageCount: number;
  /** Across the whole ranking, for the header line. */
  summary: { ranked: number; startups: number; role: number; stack: number; shared: number };
  facets: { cities: string[]; stages: string[] };
}

export type EmailTone = "direct-builder" | "shared-roots" | "product-thesis";

export interface DraftProvenanceItem {
  sentence: string;
  userFact: string;
  founderFact: string;
}

export interface EmailDraft {
  founderId: string;
  /** Full recipient address, revealed only with a draft the user generated. */
  toEmail?: string;
  subject: string;
  body: string;
  tone: EmailTone;
  wordCount: number;
  provenance: DraftProvenanceItem[];
  spamWarnings: string[];
  generatedBy: string;
}

export type OutreachStatus =
  | "Drafted"
  | "Test Sent"
  | "Sent"
  | "Replied"
  | "Meeting"
  | "No reply"
  // legacy values from older records
  | "Awaiting Reply"
  | "Follow-up Due";

export interface OutreachRecord {
  id: string;
  founderId: string;
  founderName: string;
  founderRole: string;
  startupName: string;
  domain: string;
  safeTargetEmail: string;
  testRecipientEmail: string;
  subject: string;
  body: string;
  matchScore: number;
  reasons: string[];
  status: OutreachStatus;
  sentAt: string;
  updatedAt: string;
  deliveryMode:
    | "resend-api"
    | "custom-smtp"
    | "mail-client"
    | "not-sent"
    // legacy values from older records
    | "ethereal-smtp"
    | "simulated-safe-outbox";
  previewUrl?: string;
  notes: string;
}

export type ScheduleStatus = "scheduled" | "sending" | "sent-test" | "due" | "cancelled" | "failed";

export interface ScheduledEmail {
  id: string;
  founderId: string;
  founderName: string;
  startupName: string;
  toEmail: string;
  testRecipient: string;
  subject: string;
  body: string;
  sendAt: string;
  status: ScheduleStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}
