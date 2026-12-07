import {
  Commonality,
  DraftProvenanceItem,
  EmailDraft,
  EmailTone,
  RankedFounder,
  UserBackground,
} from "@/types/outreach";

/**
 * Builds a short cold email ONLY from:
 *  - facts the user gave us (their CV / edits), and
 *  - commonalities the matcher found between the user and the founder, and
 *  - the startup's one-line description.
 * It never uses the founder's "recent milestone" text, because those claims are not
 * individually sourced yet, and a wrong claim in a cold email costs the sender credibility.
 */

const CLICHE_PHRASES = [
  "i hope this email finds you well",
  "hope you are doing well",
  "synergy",
  "delighted to",
  "esteemed organization",
  "passionate self-starter",
  "fast-paced environment",
  "please find attached",
  "kindly revert",
  "dear sir",
  "i am writing to",
];

export function auditEmailDraft(subject: string, body: string): {
  wordCount: number;
  spamWarnings: string[];
} {
  const wordCount = body.trim().split(/\s+/).filter(Boolean).length;
  const spamWarnings: string[] = [];

  if (wordCount > 140) spamWarnings.push(`${wordCount} words. Founders skim; aim for under 120.`);
  if (wordCount < 30) spamWarnings.push("Very short. Add one concrete thing you built.");
  if (subject.length > 70) spamWarnings.push("Subject is long. Keep it under ~60 characters.");
  const lower = `${subject} ${body}`.toLowerCase();
  for (const phrase of CLICHE_PHRASES) {
    if (lower.includes(phrase)) spamWarnings.push(`Cut the stock phrase "${phrase}".`);
  }
  if ((body.match(/https?:\/\//gi) || []).length > 2) {
    spamWarnings.push("More than 2 links can trip spam filters.");
  }
  if ((body.match(/!/g) || []).length > 1) spamWarnings.push("Drop the exclamation marks.");
  if (/\[your name\]/i.test(body)) spamWarnings.push("Add your name in Profile before sending.");

  return { wordCount, spamWarnings };
}

export function firstName(fullName: string): string {
  const clean = fullName.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "").trim();
  return clean.split(/\s+/)[0] || clean;
}

/** "Tool-calling infrastructure for agents." -> "tool-calling infrastructure for agents" (keeps acronyms). */
function asClause(sentence: string): string {
  const trimmed = sentence.trim().replace(/[.!]+$/, "");
  const [first, ...rest] = trimmed.split(" ");
  const keepCase = /^[A-Z0-9]{2,}/.test(first) || /[A-Z].*[A-Z]/.test(first.slice(1));
  return [keepCase ? first : first.charAt(0).toLowerCase() + first.slice(1), ...rest].join(" ");
}

/** Cut at a word boundary, never mid-word. */
function clip(text: string, max: number): string {
  const t = text.trim().replace(/[.;,]+$/, "");
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:\-–]+$/, "");
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function strongest(founder: RankedFounder): Commonality | undefined {
  const order = ["school", "company", "network", "skills"];
  return [...(founder.match.commonalities ?? [])]
    .filter((c) => order.includes(c.kind))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0];
}

/** "Final-year CS student" -> "final-year CS student"; leaves acronyms like "SDE" alone. */
function lowerFirst(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

function article(text: string): string {
  return /^[aeiou]/i.test(text) ? "an" : "a";
}

function introLine(user: UserBackground): string {
  const name = user.fullName.trim();
  const role = lowerFirst(user.currentRole.trim());
  const school = user.education[0]?.replace(/\s*\(.*?\)\s*/g, "").trim();
  if (!name) return "";
  // "final-year student at IIT Bombay" already names the school; don't repeat it.
  if (role && school && role.toLowerCase().includes(school.toLowerCase())) return `I'm ${firstName(name)}, ${article(role)} ${role}.`;
  if (role && school) return `I'm ${firstName(name)}, ${article(role)} ${role} from ${school}.`;
  if (role) return `I'm ${firstName(name)}, ${article(role)} ${role}.`;
  if (school) return `I'm ${firstName(name)}, from ${school}.`;
  return `I'm ${firstName(name)}.`;
}

function commonalitySentence(c: Commonality | undefined, founder: RankedFounder): string {
  if (!c) return "";
  switch (c.kind) {
    case "school":
      return `I saw that you also studied at ${c.label}, so I wanted to write to you directly.`;
    case "company":
      return `We've both worked at ${c.label.replace(/^Ex-/, "")}, which is part of why I'm writing to you.`;
    case "network":
      return `We both come from the ${c.label.replace(/ alumni$/, "")} system, so I wanted to write to you directly.`;
    case "skills": {
      const skills = c.label.split(", ");
      return `Most of my work is in ${joinList(skills)}, which overlaps with what ${founder.startupName} works on.`;
    }
    default:
      return "";
  }
}

function proofSentence(user: UserBackground): string {
  if (user.projects.length > 0) {
    const raw = clip(user.projects[0], 140).replace(
      /^(built|created|developed|designed|engineered|shipped|launched|made|implemented)\s+/i,
      ""
    );
    // "Name: what it does" reads better as "Name (what it does)"
    // Split at the LAST colon/dash within the first ~70 chars, so "Postings: Doctors Network: Shipped…"
    // becomes "Postings: Doctors Network" + "shipped…".
    const m = raw.match(/^(.{3,70})\s*[:–—]\s+(.+)$/);
    if (m) return `I recently built ${m[1].trim()} (${lowerFirst(m[2].trim())}).`;
    return `One recent project: ${raw}.`;
  }
  if (user.skills.length > 0) {
    return `I mostly work with ${joinList(user.skills.slice(0, 3))}.`;
  }
  return "";
}

function askSentence(user: UserBackground, founder: RankedFounder): string {
  const role = user.targetRole.trim();
  const what = role ? `${article(role)} ${lowerFirst(role)} role` : "joining the team";
  return `Would you be open to a 15-minute call about ${what} at ${founder.startupName}? Happy to send my resume or a short demo first.`;
}

function subjectLine(user: UserBackground, founder: RankedFounder, c: Commonality | undefined): string {
  const role = user.targetRole.trim();
  switch (c?.kind) {
    case "school":
      return `Also from ${c.label}, interested in ${founder.startupName}`;
    case "company":
      return `Also ${c.label.replace(/^Ex-/, "ex-")}, interested in ${founder.startupName}`;
    case "network": {
      const sys = c.label.replace(/ alumni$/, "");
      return `Also from ${/^[AEIOU]/.test(sys) ? "an" : "a"} ${sys}, interested in ${founder.startupName}`;
    }
    default:
      return role
        ? `${role} interested in ${founder.startupName}`
        : `Interested in working at ${founder.startupName}`;
  }
}

export function generateGroundedDraft(
  user: UserBackground,
  founder: RankedFounder,
  tone: EmailTone = "direct-builder"
): EmailDraft {
  const fFirst = firstName(founder.name);
  const senderName = user.fullName.trim() || "[Your name]";
  const c = strongest(founder);
  const provenance: DraftProvenanceItem[] = [];

  const intro = introLine(user);
  if (intro) {
    provenance.push({
      sentence: intro,
      userFact: [user.currentRole, user.education[0]].filter(Boolean).join(" · ") || user.fullName,
      founderFact: "—",
    });
  }

  const common = commonalitySentence(c, founder);
  if (common && c) {
    provenance.push({ sentence: common, userFact: c.userFact, founderFact: c.founderFact });
  }

  const product = `I've been following what ${founder.startupName} is building: ${asClause(founder.oneLiner)}.`;
  provenance.push({
    sentence: product,
    userFact: "—",
    founderFact: `${founder.startupName}: ${founder.oneLiner}`,
  });

  const proof = proofSentence(user);
  if (proof) {
    provenance.push({
      sentence: proof,
      userFact: user.projects[0] ? `Project: ${user.projects[0]}` : `Skills: ${user.skills.join(", ")}`,
      founderFact: "—",
    });
  }

  const ask = askSentence(user, founder);

  // Tone only changes order and length; the facts are identical.
  let paragraphs: string[];
  if (tone === "product-thesis") {
    paragraphs = [
      [product, intro].filter(Boolean).join(" "),
      [proof, common].filter(Boolean).join(" "),
      ask,
    ];
  } else if (tone === "shared-roots") {
    paragraphs = [[intro, common].filter(Boolean).join(" "), [product, proof].filter(Boolean).join(" "), ask];
  } else {
    paragraphs = [[intro, common].filter(Boolean).join(" "), [product, proof].filter(Boolean).join(" "), ask];
  }

  const link = user.portfolioUrl?.trim();
  const body = [
    `Hi ${fFirst},`,
    ...paragraphs.filter(Boolean),
    link ? `My work: ${link}` : "",
    `Best,\n${senderName}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const subject = subjectLine(user, founder, c);
  const { wordCount, spamWarnings } = auditEmailDraft(subject, body);

  return {
    founderId: founder.id,
    subject,
    body,
    tone,
    wordCount,
    provenance,
    spamWarnings,
    generatedBy: "Template (facts only)",
  };
}

/** The only facts an AI rewrite is allowed to use. */
export function buildFactSheet(user: UserBackground, founder: RankedFounder): string {
  const lines = [
    `SENDER name: ${user.fullName || "(unknown, sign as [Your name])"}`,
    user.currentRole && `SENDER current role: ${user.currentRole}`,
    user.targetRole && `SENDER wants: ${user.targetRole}`,
    user.education.length && `SENDER education: ${user.education.join("; ")}`,
    user.pastCompanies.length && `SENDER worked at: ${user.pastCompanies.join("; ")}`,
    user.skills.length && `SENDER skills: ${user.skills.slice(0, 8).join(", ")}`,
    user.projects.length && `SENDER projects: ${user.projects.slice(0, 2).join(" | ")}`,
    `RECIPIENT: ${founder.name}, ${founder.role} at ${founder.startupName}`,
    `STARTUP does: ${founder.oneLiner}`,
    ...(founder.match.commonalities ?? [])
      .filter((c) => ["school", "company", "network", "skills"].includes(c.kind))
      .map((c) => `SHARED: ${c.userFact}; ${c.founderFact}`),
  ];
  return lines.filter(Boolean).join("\n");
}

const ALLOWED_CAPITALIZED = new Set([
  "hi", "hello", "hey", "i", "i'm", "i've", "i'd", "i'll", "best", "thanks", "thank", "regards",
  "would", "happy", "most", "we", "we've", "my", "your", "you", "it", "it's", "that", "this",
  "as", "if", "and", "but", "so", "also", "recently", "currently", "since", "looking", "after",
  "the", "a", "an", "in", "on", "at", "for", "with", "both", "our", "let", "could", "can",
  "cheers", "warm", "linkedin", "github", "resume", "cv", "monday", "tuesday", "wednesday",
  "thursday", "friday", "ai", "ml", "api", "apis", "sdk", "re", "quick", "fellow", "interested",
]);

/**
 * Rejects an AI rewrite that introduces names or numbers not present in the fact sheet.
 * Cheap, deterministic, and catches the usual failure (invented companies, funding amounts, years).
 */
export function checkGrounding(output: string, factSheet: string): { ok: boolean; unknown: string[] } {
  const allowed = factSheet.toLowerCase();
  const unknown = new Set<string>();

  for (const num of output.match(/\$?\d[\d,.]*\s*(?:%|[kKmMbB]|cr|crore|lakh)?/g) ?? []) {
    const digits = num.replace(/[^\d]/g, "");
    if (digits === "15" || digits === "10" || digits === "20" || digits === "30") continue; // call lengths
    if (!allowed.includes(digits)) unknown.add(num.trim());
  }

  // Proper-noun check. Capitalised words at the start of a sentence, and words in a
  // Title Case subject line, are ordinary English, so only mid-sentence capitals count.
  const lines = output.split(/\n+/);
  lines.forEach((line, lineIdx) => {
    const words = line.split(/\s+/).filter(Boolean);
    const titleCase =
      lineIdx === 0 && words.filter((w) => /^[A-Z]/.test(w)).length / Math.max(1, words.length) > 0.5;
    words.forEach((raw, i) => {
      const word = raw.replace(/^[^A-Za-z0-9$]+|[^A-Za-z0-9+#]+$/g, "");
      if (!/^[A-Z]/.test(word)) return;
      const sentenceStart = i === 0 || /[.!?:]["')]?$/.test(words[i - 1]);
      const looksLikeName = /[A-Z].*[A-Z]|\d/.test(word.slice(1)); // "DevRev", "B2B", "GPT4"
      if ((sentenceStart || titleCase) && !looksLikeName) return;
      const w = word.toLowerCase();
      if (ALLOWED_CAPITALIZED.has(w) || allowed.includes(w)) return;
      unknown.add(word);
    });
  });

  return { ok: unknown.size === 0, unknown: [...unknown] };
}
