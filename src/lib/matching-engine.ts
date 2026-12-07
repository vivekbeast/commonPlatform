import {
  Commonality,
  FounderProfile,
  MatchBreakdown,
  RankedFounder,
  RelevanceFactor,
  UserBackground,
} from "@/types/outreach";

/**
 * Relevance ranking: "the reason each one is relevant to this user" (brief, Find the right people).
 *
 * Shared background is ONE factor, not the whole score. For startup hiring the stronger
 * signals are whether the startup hires for your role and works in your stack.
 *
 *   role fit        25  their stated hiring focus vs. the role you want
 *   stack fit       25  your skills found in what they build / hire for
 *   background      20  same college (20), same past company (18), same IIT/NIT/IIM system (10)
 *   interest        15  a sector you picked (8) + project/product similarity (up to 7)
 *   stage fit       10  early-stage teams score higher for students & interns
 *   location         5  your preferred city
 *
 * Every factor returns a plain sentence saying where it came from. "Hiring focus" is the
 * startup's stated focus in our dataset, not a live job post; live openings would come from
 * job-alert import or careers pages (see Job alerts).
 */

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "your", "their", "have",
  "been", "will", "about", "build", "building", "built", "team", "india", "indian",
  "startup", "startups", "platform", "using", "work", "worked", "working", "role",
  "our", "are", "was", "were", "has", "its", "who", "all", "across", "more",
]);

const CONCEPT_SYNONYMS: Record<string, string[]> = {
  ai: ["llm", "generative", "agent", "agents", "ml", "nlp"],
  agents: ["agentic", "ai", "automation", "workflow", "llm"],
  llm: ["ai", "generative", "nlp", "rag", "embeddings"],
  voice: ["speech", "audio", "asr", "tts", "webrtc"],
  fintech: ["payments", "upi", "billing", "credit", "banking", "lending", "kyc"],
  payments: ["fintech", "upi", "billing", "payouts"],
  devtools: ["sdk", "api", "apis", "developer", "infra"],
  frontend: ["react", "nextjs", "typescript", "ui"],
  backend: ["nodejs", "python", "go", "apis", "distributed", "sql"],
  saas: ["b2b", "enterprise", "workflow", "automation"],
  health: ["doctors", "medical", "healthcare", "care"],
};

/** What each kind of role usually shows up as in a startup's hiring focus. */
const ROLE_FAMILIES: { test: RegExp; label: string; keywords: string[] }[] = [
  // Role words only. Technologies (React, Python…) are counted once, under stack fit.
  { test: /front.?end|ui engineer|web developer/i, label: "frontend", keywords: ["frontend", "front end", "full stack", "fullstack", "ui", "web", "design system", "developer experience"] },
  { test: /back.?end|platform|infra|devops|\bsre\b/i, label: "backend", keywords: ["backend", "back end", "full stack", "fullstack", "distributed systems", "api", "apis", "infra", "platform", "sdk engineering", "systems"] },
  { test: /\bai\b|\bml\b|machine learning|data scien|\bllm\b|\bnlp\b/i, label: "AI/ML", keywords: ["ai", "ml", "llm", "nlp", "speech", "voice ai", "inference", "applied ai", "ml systems", "deep learning", "speech models", "ai agents"] },
  { test: /mobile|android|\bios\b|react native|flutter/i, label: "mobile", keywords: ["mobile", "android", "ios", "react native", "flutter"] },
  { test: /product manager|\bpm\b/i, label: "product", keywords: ["=product", "product management", "product manager", "product strategy"] },
  { test: /design/i, label: "design", keywords: ["design", "ui", "ux", "product design"] },
  { test: /founder'?s office|operations|growth|bizops|strategy/i, label: "founder's office", keywords: ["growth", "operations", "strategy", "go to market"] },
  { test: /data (engineer|analyst)|analytics/i, label: "data", keywords: ["data", "analytics", "data engineering", "pipelines"] },
  // broadest last
  { test: /full.?stack|product engineer|founding engineer|software (engineer|developer)|\bsde\b|\bswe\b|developer|engineer/i, label: "full-stack", keywords: ["full stack", "fullstack", "frontend", "front end", "backend", "back end", "web", "sdk engineering", "product engineering"] },
];

/** Lowercase, strip punctuation, collapse spaces. "Full-Stack" -> "full stack". */
export function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#\s]/g, " ").replace(/\s+/g, " ").trim();
}

/** True if `needle` appears in `hay` as whole words. */
function containsPhrase(hay: string, needle: string): boolean {
  const n = normalizeText(needle);
  if (n.length < 2) return false;
  return ` ${normalizeText(hay)} `.includes(` ${n} `);
}

function tokenize(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of normalizeText(text).split(" ")) {
    if (token.length < 2 || STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
    for (const syn of CONCEPT_SYNONYMS[token] ?? []) counts.set(syn, (counts.get(syn) ?? 0) + 0.35);
  }
  return counts;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const [k, v] of a) {
    magA += v * v;
    const w = b.get(k);
    if (w) dot += v * w;
  }
  for (const w of b.values()) magB += w * w;
  return magA && magB ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0;
}

/** Institution system, checked most-specific first so "IIIT" is never read as "IIT". */
function getSchoolSystem(school: string): string | null {
  const n = ` ${normalizeText(school)} `;
  if (n.includes(" iiit ")) return "IIIT";
  if (n.includes(" iit ") || n.includes(" indian institute of technology ")) return "IIT";
  if (n.includes(" iim ") || n.includes(" indian institute of management ")) return "IIM";
  if (n.includes(" nit ") || n.includes(" national institute of technology ")) return "NIT";
  if (n.includes(" bits ")) return "BITS";
  return null;
}

function schoolDisplayName(school: string): string {
  return school.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

/** Students, interns and recent grads get more out of small early-stage teams. */
export function isEarlyCareer(user: UserBackground): boolean {
  const signals = `${user.currentRole} ${user.targetRole} ${user.rawCvText.slice(0, 3000)}`;
  return /\b(student|intern|internship|fresher|graduate|final.?year|undergrad|b\.?tech|b\.?e\.)\b/i.test(signals) || user.pastCompanies.length === 0;
}

function roleFamily(user: UserBackground) {
  const target = user.targetRole.trim() || user.currentRole.trim();
  if (!target) return null;
  return ROLE_FAMILIES.find((f) => f.test.test(target)) ?? null;
}

export function scoreFounderMatch(user: UserBackground, founder: FounderProfile): MatchBreakdown {
  const commonalities: Commonality[] = [];
  const factors: RelevanceFactor[] = [];
  const first = founder.name.replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, "").split(" ")[0];

  // ---- 1. Role fit (25): does their stated hiring focus cover the role you want?
  const family = roleFamily(user);
  let roleScore = 0;
  let roleDetail = "Add the role you want to see who hires for it.";
  let roleWhy = "";
  if (family) {
    // "=word" means the focus item must be exactly that word ("Product", not "Product Engineering").
    const hits = (h: string, k: string) =>
      k.startsWith("=") ? normalizeText(h) === k.slice(1) : containsPhrase(h, k) || containsPhrase(k, h);
    const inFocus = founder.hiringFocus.filter((h) => family.keywords.some((k) => hits(h, k)));
    const inDomain = founder.skillsAndDomains.filter((h) => family.keywords.some((k) => !k.startsWith("=") && containsPhrase(h, k)));
    if (inFocus.length >= 2) roleScore = 25;
    else if (inFocus.length === 1) roleScore = 18;
    else if (inDomain.length) roleScore = 8;
    roleDetail = inFocus.length
      ? `${founder.startupName}'s stated hiring focus includes ${inFocus.slice(0, 3).join(", ")}, which fits a ${family.label} role.`
      : inDomain.length
        ? `${founder.startupName} works on ${inDomain.slice(0, 2).join(", ")}, but its stated hiring focus is elsewhere.`
        : `${founder.startupName}'s stated hiring focus (${founder.hiringFocus.slice(0, 3).join(", ")}) doesn't line up with a ${family.label} role.`;
    if (inFocus.length) roleWhy = `Hiring focus: ${inFocus[0]}`;
  }
  factors.push({ key: "role", label: "Role fit", score: roleScore, max: 25, detail: roleDetail });

  // ---- 2. Stack fit (25): your skills that appear in what they build or hire for
  const targets = [...founder.hiringFocus, ...founder.skillsAndDomains];
  const matched: string[] = [];
  for (const skill of user.skills) {
    if (matched.some((m) => normalizeText(m) === normalizeText(skill))) continue;
    if (targets.some((t) => containsPhrase(t, skill) || containsPhrase(skill, t))) matched.push(skill);
  }
  const stackScore = Math.min(25, matched.length * 7);
  factors.push({
    key: "stack",
    label: "Stack fit",
    score: stackScore,
    max: 25,
    detail: matched.length
      ? `You know ${matched.slice(0, 4).join(", ")}; ${founder.startupName} works with ${matched.length > 1 ? "these" : "this"}.`
      : `None of your listed skills appear in ${founder.startupName}'s stack (${targets.slice(0, 3).join(", ")}).`,
  });
  if (matched.length) {
    const top = matched.slice(0, 2);
    commonalities.push({
      kind: "skills",
      label: top.join(", "),
      userFact: `Your skills include ${top.join(" and ")}`,
      founderFact: `${founder.startupName}'s listed focus includes ${top.join(" and ")}`,
    });
  }

  // ---- 3. Shared background (20): college, past company, institution system
  let bgScore = 0;
  const bgParts: string[] = [];
  const isSpecificSchool = (alias: string) => {
    const n = normalizeText(alias);
    return n.length >= 3 && !/^(iit|iiit|iim|nit|bits)( (indian )?engineering)?$/.test(n);
  };
  let schoolHit: string | null = null;
  outerSchool: for (const u of user.education) {
    for (const fs of founder.education) {
      const name = schoolDisplayName(fs);
      if ([name, ...founder.normalizedSchools].filter(isSpecificSchool).some((a) => containsPhrase(u, a))) {
        schoolHit = name;
        break outerSchool;
      }
    }
  }
  if (schoolHit) {
    bgScore = 20;
    bgParts.push(`you both studied at ${schoolHit}`);
    commonalities.push({ kind: "school", label: schoolHit, userFact: `You studied at ${schoolHit}`, founderFact: `${founder.name} studied at ${schoolHit}` });
  } else {
    netLoop: for (const u of user.education) {
      const sys = getSchoolSystem(u);
      if (!sys) continue;
      for (const fs of founder.education) {
        if (getSchoolSystem(fs) === sys) {
          bgScore = 10;
          bgParts.push(`you're both from the ${sys} system`);
          commonalities.push({ kind: "network", label: `${sys} alumni`, userFact: `You studied at ${u}`, founderFact: `${founder.name} studied at ${schoolDisplayName(fs)}` });
          break netLoop;
        }
      }
    }
  }
  let companyHit: string | null = null;
  for (const u of user.pastCompanies) {
    const hit = founder.pastCompanies.find((f) => containsPhrase(u, f) || containsPhrase(f, u));
    if (hit) {
      companyHit = hit.replace(/\s*\(.*?\)\s*/g, "").trim();
      break;
    }
  }
  if (companyHit) {
    bgScore = Math.min(20, bgScore + 18);
    bgParts.push(`you've both worked at ${companyHit}`);
    commonalities.push({ kind: "company", label: `Ex-${companyHit}`, userFact: `You worked at ${companyHit}`, founderFact: `${founder.name} worked at ${companyHit}` });
  }
  factors.push({
    key: "background",
    label: "Shared background",
    score: bgScore,
    max: 20,
    detail: bgParts.length
      ? `${bgParts.join(" and ")}.`.replace(/^./, (c) => c.toUpperCase())
      : `No shared college or past company with ${first}. That's normal; it only adds a personal hook.`,
  });

  // ---- 4. Interest (15): your sector picks + how close your projects are to their product
  const sectorPicked = user.preferredSectors.includes(founder.sector);
  const sim = cosineSimilarity(
    tokenize([...user.projects, ...user.interests, ...user.skills, user.targetRole].join(" ")),
    tokenize([founder.oneLiner, ...founder.hiringFocus, ...founder.skillsAndDomains].join(" "))
  );
  const simScore = Math.min(7, Math.round(sim * 16));
  const interestScore = (sectorPicked ? 8 : 0) + simScore;
  factors.push({
    key: "interest",
    label: "Interest",
    score: interestScore,
    max: 15,
    detail: [
      sectorPicked ? `${founder.sector} is one of your picks.` : user.preferredSectors.length ? `${founder.sector} isn't one of your picks.` : "",
      simScore >= 4 ? "Your projects are close to what they build." : "",
    ]
      .filter(Boolean)
      .join(" ") || "No sector picked yet.",
  });
  if (sectorPicked) {
    commonalities.push({ kind: "sector", label: founder.sector, userFact: `You want to work in ${founder.sector}`, founderFact: `${founder.startupName} is a ${founder.sector} startup` });
  }

  // ---- 5. Stage fit (10)
  const early = isEarlyCareer(user);
  const stagePoints: Record<string, [number, number]> = {
    Seed: [10, 8],
    "Series A": [9, 9],
    "Series B": [6, 9],
    "Series C": [4, 7],
    Growth: [3, 6],
  };
  const stageScore = (stagePoints[founder.stage] ?? [5, 5])[early ? 0 : 1];
  factors.push({
    key: "stage",
    label: "Stage fit",
    score: stageScore,
    max: 10,
    detail: early
      ? `${founder.stage}, about ${founder.teamSizeEstimate} people. ${stageScore >= 9 ? "Small teams like this hire early-career builders and founders still read cold email." : "Bigger teams usually hire through formal channels."}`
      : `${founder.stage}, about ${founder.teamSizeEstimate} people.`,
  });

  // ---- 6. Location (5)
  const anyCity = !user.preferredCity || user.preferredCity === "Any";
  const cityMatch = !anyCity && normalizeText(user.preferredCity) === normalizeText(founder.city);
  const locScore = cityMatch ? 5 : anyCity ? 3 : 0;
  factors.push({
    key: "location",
    label: "Location",
    score: locScore,
    max: 5,
    detail: cityMatch ? `${founder.city}, your preferred city.` : anyCity ? `${founder.city}. You're open to any city.` : `${founder.city}, not ${user.preferredCity}.`,
  });
  if (cityMatch) {
    commonalities.push({ kind: "city", label: founder.city, userFact: `You prefer ${user.preferredCity}`, founderFact: `${founder.startupName} is based in ${founder.city}` });
  }

  // Short reasons for the table, strongest personal hook first.
  const why: string[] = [];
  if (schoolHit) why.push(`${schoolHit} alum`);
  else if (bgScore >= 10 && commonalities.find((c) => c.kind === "network")) why.push(commonalities.find((c) => c.kind === "network")!.label);
  if (companyHit) why.push(`Ex-${companyHit}`);
  if (roleWhy) why.push(roleWhy);
  if (matched.length) why.push(`Uses ${matched.slice(0, 2).join(", ")}`);
  if (sectorPicked) why.push(`${founder.sector} (your pick)`);
  if (early && stageScore >= 9) why.push(`${founder.stage} · small team`);
  if (cityMatch) why.push(founder.city);

  const totalScore = Math.min(100, factors.reduce((s, f) => s + f.score, 0));
  const ordered = [...factors].sort((a, b) => b.score / b.max - a.score / a.max);

  return {
    totalScore,
    commonalities,
    factors: ordered,
    why: why.slice(0, 3),
    reasons: ordered
      .filter((f) => f.score > 0)
      .slice(0, 4)
      .map((f) => ({
        label: f.label,
        detail: f.detail,
        category: f.key === "background" ? "education" : f.key === "stack" || f.key === "role" ? "skills" : f.key === "location" || f.key === "stage" ? "location" : "semantic",
      })),
    sharedHighlights: commonalities.map((c) => c.label),
  };
}

export function rankFounders(user: UserBackground, founders: FounderProfile[]): RankedFounder[] {
  return founders
    .map((founder) => ({ ...founder, match: scoreFounderMatch(user, founder) }))
    .sort((a, b) => b.match.totalScore - a.match.totalScore || a.startupName.localeCompare(b.startupName));
}
