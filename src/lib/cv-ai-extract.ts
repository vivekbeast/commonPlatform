import { runFreeModelCompletion } from "@/lib/free-llm-router";
import { UserBackground } from "@/types/outreach";

/**
 * AI resume extraction (runs once per upload, free Workers AI tier).
 *
 * The model only READS the resume. Every value it returns is checked against the resume
 * text and dropped if it isn't actually there, so it can't invent a college, company or
 * skill. The rule-based parser stays as the fallback when AI is unavailable.
 *
 * Cost: ~2k input + ~600 output tokens per resume. On Llama 3.3 70B that is a fraction of a
 * cent; the free 10k-neurons/day allowance covers dozens of uploads a day.
 */

const MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct-fast"];

const SYSTEM = `You extract facts from a resume. Copy values exactly as written in the resume. Never guess, infer or add anything that is not written.
Return ONLY this JSON (use [] or "" when something is missing):
{"fullName":"","email":"","currentRole":"","education":[""],"pastCompanies":[""],"skills":[""],"projects":[{"name":"","description":""}],"links":[""]}
Rules:
- education: institution names only (e.g. "IIT Bombay", "East Point College of Engineering and Technology"), no degrees or years.
- pastCompanies: employers from work experience or internships only. Not schools, not clients, not tools.
- skills: technologies, languages, frameworks and tools as written (e.g. "React.js", "Django REST Framework").
- projects: the project name, and its first description line copied from the resume.
- currentRole: the most recent job title with its company (e.g. "Software Developer Intern at aurus.ai"), or the student status if no job.`;

export interface AiExtraction {
  fields: Partial<UserBackground>;
  model: string;
  dropped: string[];
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").replace(/\s+/g, " ").trim();
}

/** True if `value` really appears in the resume (punctuation/case-insensitive). */
function appearsIn(text: string, value: string): boolean {
  const v = norm(value);
  return v.length >= 2 && ` ${text} `.includes(` ${v} `);
}

/** For sentences: most of the words must appear in the resume. */
function mostlyIn(text: string, value: string, ratio = 0.8): boolean {
  const words = norm(value).split(" ").filter((w) => w.length > 2);
  if (!words.length) return false;
  const hits = words.filter((w) => ` ${text} `.includes(` ${w} `)).length;
  return hits / words.length >= ratio;
}

export async function aiExtractResume(rawText: string): Promise<AiExtraction | null> {
  const text = rawText.slice(0, 12_000);
  const normText = norm(text);

  for (const model of MODELS) {
    const res = await runFreeModelCompletion({
      provider: "cf-workers-ai",
      modelId: model,
      systemPrompt: SYSTEM,
      userPrompt: `RESUME:\n${text}`,
      maxTokens: 1100,
      timeoutMs: 30_000,
    });
    if (!res.text) continue;
    const raw = tryParse(res.text);
    if (!raw) continue;

    const dropped: string[] = [];
    const keepList = (v: unknown, check: (s: string) => boolean) =>
      (Array.isArray(v) ? v : [])
        .map((x) => String(x ?? "").trim())
        .filter(Boolean)
        .filter((x) => (check(x) ? true : (dropped.push(x), false)));

    const projects = (Array.isArray(raw.projects) ? raw.projects : [])
      .map((p) => (typeof p === "object" && p ? (p as { name?: string; description?: string }) : { name: String(p) }))
      .filter((p) => p.name && appearsIn(normText, p.name))
      .map((p) => {
        const desc = (p.description || "").trim();
        return desc && mostlyIn(normText, desc) ? `${p.name!.trim()}: ${desc.replace(/^[•\-\s]+/, "")}` : p.name!.trim();
      });

    const fullName = String(raw.fullName ?? "").trim();
    const email = String(raw.email ?? "").trim();
    const currentRole = String(raw.currentRole ?? "").trim();
    const links = keepList(raw.links, (l) => /^https?:\/\//i.test(l) && text.includes(l));

    return {
      // The model that actually answered (a proxy may substitute a different one).
      model: res.usedModel || model,
      dropped,
      fields: {
        fullName: fullName && appearsIn(normText, fullName) ? fullName : "",
        email: email && text.toLowerCase().includes(email.toLowerCase()) ? email : "",
        currentRole: currentRole && mostlyIn(normText, currentRole, 0.7) ? currentRole : "",
        education: keepList(raw.education, (x) => appearsIn(normText, x)),
        pastCompanies: keepList(raw.pastCompanies, (x) => appearsIn(normText, x)),
        skills: keepList(raw.skills, (x) => appearsIn(normText, x)),
        projects,
        portfolioUrl: links.find((l) => /github|portfolio|vercel|netlify|\.me\b|\.dev\b/i.test(l)) || "",
      },
    };
  }
  return null;
}

function tryParse(t: string): Record<string, unknown> | null {
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

/** Combine rule-based + AI results. AI fills gaps; known canonical names win on duplicates. */
export function mergeExtractions(base: UserBackground, ai: Partial<UserBackground>): UserBackground {
  const mergeList = (a: string[], b: string[] = []) => {
    const out = [...a];
    for (const x of b) {
      const nx = norm(x);
      if (!out.some((y) => norm(y) === nx || norm(y).includes(nx) || nx.includes(norm(y)))) out.push(x);
    }
    return out;
  };
  return {
    ...base,
    fullName: base.fullName || ai.fullName || "",
    email: base.email || ai.email || "",
    currentRole: base.currentRole || ai.currentRole || "",
    portfolioUrl: base.portfolioUrl || ai.portfolioUrl || "",
    education: mergeList(base.education, ai.education),
    pastCompanies: mergeList(base.pastCompanies, ai.pastCompanies),
    skills: mergeList(base.skills, ai.skills),
    // AI projects come with a cleaner name + description, so prefer them when present.
    projects: ai.projects && ai.projects.length ? ai.projects.slice(0, 5) : base.projects,
  };
}
