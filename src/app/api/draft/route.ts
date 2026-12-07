import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getFounderById } from "@/lib/db";
import {
  auditEmailDraft,
  buildFactSheet,
  checkGrounding,
  generateGroundedDraft,
} from "@/lib/email-generator";
import { parseModelDraftJson, runFreeModelCompletion } from "@/lib/free-llm-router";
import { scoreFounderMatch } from "@/lib/matching-engine";
import { checkRateLimit } from "@/lib/security";
import { userBackgroundSchema } from "@/lib/validation";
import { RankedFounder, UserBackground } from "@/types/outreach";

const draftBody = z.object({
  founderId: z.string().min(1).max(80),
  user: userBackgroundSchema,
  tone: z.enum(["direct-builder", "shared-roots", "product-thesis"]).default("direct-builder"),
  mode: z.enum(["ai", "template"]).default("template"),
});

const SYSTEM_PROMPT = `You write short cold emails from a job seeker to an Indian startup founder.
Rules:
- Use ONLY the facts given. Never add companies, schools, numbers, funding, dates or achievements that are not in the facts.
- 70 to 110 words. Plain, warm, specific. No flattery, no buzzwords, no "I hope this email finds you well".
- Open with "Hi <recipient first name>,". Mention the strongest SHARED fact early if there is one.
- One concrete line about a SENDER project or skill. End by asking for a 15-minute call. Sign off with the sender's first name.
- Output ONLY JSON: {"subject": "...", "body": "..."}. Subject under 60 characters. Use \\n for line breaks.`;

/**
 * POST { founderId, user, tone?, mode?: "template" | "ai" }  (signed-in only)
 * The founder is loaded server-side, so the full address is revealed only here,
 * one founder at a time, for a draft the user asked for.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const rl = await checkRateLimit(`draft:${auth.user.id}`, 80, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many drafts at once. Try again in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const input = draftBody.safeParse(await req.json().catch(() => ({})));
    if (!input.success) return NextResponse.json({ error: "Invalid draft request." }, { status: 400 });
    const body = input.data;
    const profile: UserBackground = body.user;
    const base = await getFounderById(body.founderId);
    if (!base) return NextResponse.json({ error: "Founder not found." }, { status: 404 });

    const founder: RankedFounder = { ...base, match: scoreFounderMatch(profile, base) };
    const draft = { ...generateGroundedDraft(profile, founder, body.tone), toEmail: base.safeDemoEmail };

    if (body.mode !== "ai") return NextResponse.json({ draft });

    const facts = buildFactSheet(profile, founder);
    const res = await runFreeModelCompletion({
      provider: "cf-workers-ai",
      modelId: "@cf/meta/llama-3.1-8b-instruct-fast",
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: `FACTS:\n${facts}`,
    });
    if (!res.text) return NextResponse.json({ draft, note: "AI is busy right now, kept the original." });

    const parsed = parseModelDraftJson(res.text);
    if (!parsed?.subject || !parsed?.body) {
      return NextResponse.json({ draft, note: "AI reply was garbled, kept the original." });
    }
    const aiBody = parsed.body
      .replace(/\\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    const aiSubject = parsed.subject.trim();
    const grounding = checkGrounding(`${aiSubject}\n${aiBody}`, `${facts}\n${draft.body}`);
    if (!grounding.ok) {
      return NextResponse.json({
        draft,
        note: `AI added things you never said (${grounding.unknown.slice(0, 3).join(", ")}), so we kept the original.`,
      });
    }
    // Keep the portfolio line if the user has one; models tend to drop it.
    const link = profile.portfolioUrl?.trim();
    const finalBody = link && !aiBody.includes(link) ? aiBody.replace(/\n\n(Best|Thanks|Cheers|Regards)/i, `\n\nMy work: ${link}\n\n$1`) : aiBody;
    const audit = auditEmailDraft(aiSubject, finalBody);
    return NextResponse.json({
      draft: {
        ...draft,
        subject: aiSubject,
        body: finalBody,
        wordCount: audit.wordCount,
        spamWarnings: audit.spamWarnings,
        generatedBy: "AI rewrite (Llama 3.1 8B)",
      },
      note: "AI rewrite: no new names or numbers, but read it, it can still overstate.",
    });
  } catch (err) {
    console.error("Draft generation failed:", err);
    return NextResponse.json({ error: "Failed to generate draft." }, { status: 500 });
  }
}
