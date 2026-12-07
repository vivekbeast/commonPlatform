import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import { aiExtractResume, mergeExtractions } from "@/lib/cv-ai-extract";
import { extractBackgroundFromText } from "@/lib/cv-extractor";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { userBackgroundSchema } from "@/lib/validation";
import { UserBackground } from "@/types/outreach";

/** Resumes are a few thousand characters; the cap keeps parsing and the AI call cheap. */
const MAX_TEXT = 60_000;

/** User-typed corrections sent with the upload, size-capped and type-checked. */
function safeOverrides(raw: unknown): Partial<UserBackground> {
  const parsed = userBackgroundSchema.partial().safeParse(raw ?? {});
  return parsed.success ? (Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined)) as Partial<UserBackground>) : {};
}

/** Public (people upload before signing up), so it is rate-limited per IP. Nothing is stored here. */
export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(`parse-cv:${getClientIp(req)}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: `Too many uploads. Try again in ${rl.retryAfterSec}s.` }, { status: 429 });
  }
  try {
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const extraText = String(formData.get("extraText") || "");
      const overridesRaw = formData.get("overrides");
      let overrides: Partial<UserBackground> = {};

      if (typeof overridesRaw === "string" && overridesRaw.trim()) {
        try {
          overrides = safeOverrides(JSON.parse(overridesRaw.slice(0, 50_000)));
        } catch {
          overrides = {};
        }
      }

      let extractedFromFile = "";
      let fileMethod = "Upload";

      if (file instanceof File && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) {
          return NextResponse.json(
            { error: "File exceeds 5MB limit. Please upload a compact CV PDF or TXT." },
            { status: 400 }
          );
        }

        const fileName = file.name.toLowerCase();
        if (fileName.endsWith(".pdf") || file.type === "application/pdf") {
          const buffer = new Uint8Array(await file.arrayBuffer());
          const pdfResult = await extractText(buffer, { mergePages: true });
          extractedFromFile = Array.isArray(pdfResult.text)
            ? pdfResult.text.join("\n")
            : String(pdfResult.text || "");
          fileMethod = "PDF";
        } else {
          extractedFromFile = await file.text();
          fileMethod = "Text file";
        }
      }

      const combinedText = [extractedFromFile, extraText.slice(0, MAX_TEXT)].filter(Boolean).join("\n\n").slice(0, MAX_TEXT);
      if (!combinedText.trim()) {
        return NextResponse.json(
          { error: "Please upload a PDF/TXT resume or paste your background details." },
          { status: 400 }
        );
      }

      return NextResponse.json(await extractWithAi(combinedText, overrides, fileMethod));
    }

    const body = (await req.json()) as { text?: string; overrides?: Partial<UserBackground> };
    const rawText = String(body.text || "").slice(0, MAX_TEXT);
    const overrides = safeOverrides(body.overrides);

    if (!rawText.trim() && !overrides.skills?.length && !overrides.education?.length) {
      return NextResponse.json(
        { error: "No resume text or background fields provided." },
        { status: 400 }
      );
    }

    return NextResponse.json(await extractWithAi(rawText, overrides, "Pasted text"));
  } catch (err) {
    console.error("CV parse failed:", err);
    return NextResponse.json(
      { error: "Could not parse the uploaded CV. Try pasting text directly or uploading a standard text-based PDF." },
      { status: 500 }
    );
  }
}

/**
 * Rule-based parse first (instant, never fails), then AI extraction to fill what the rules
 * miss (unknown colleges/companies, all skills, clean project names). AI values are verified
 * against the resume text inside aiExtractResume, so nothing invented gets through.
 */
async function extractWithAi(text: string, overrides: Partial<UserBackground>, source: string) {
  const base = extractBackgroundFromText(text, overrides);
  const ai = await aiExtractResume(text).catch(() => null);
  const profile = ai ? mergeExtractions(base, ai.fields) : base;
  profile.extractionMethod = ai ? `${source} + AI (${ai.model.split("/").pop()})` : `${source} + rules`;
  return {
    profile,
    extraction: {
      ai: Boolean(ai),
      model: ai?.model ?? null,
      // Values the AI suggested that are NOT in the resume, so they were thrown away.
      rejected: ai?.dropped.length ?? 0,
    },
  };
}
