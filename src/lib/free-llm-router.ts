import { getCloudflareBindings, getRuntimeEnv, isWorkersRuntime } from "@/lib/cf-env";

export type FreeProviderKind = "grounded" | "cf-workers-ai" | "ollama" | "dsh-local";

export interface FreeModelOption {
  id: string;
  name: string;
  provider: FreeProviderKind;
  openWeights: boolean;
  description: string;
}

export interface FreeCompletionResult {
  text: string | null;
  usedProvider: FreeProviderKind;
  usedModel: string;
  authLane?: "local" | "cloudflare-edge";
  fallbackReason?: string;
}

async function probeJson<T>(url: string, timeoutMs = 1500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function escapeControlCharsInsideJsonStrings(rawJson: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < rawJson.length; i += 1) {
    const ch = rawJson[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
    }
    out += ch;
  }
  return out;
}

/**
 * Parses model output expecting `{ subject, body }`, tolerating markdown fences
 * and unescaped newlines inside JSON string literals returned by edge/local LLMs.
 */
export function parseModelDraftJson(rawText: string): {
  subject?: string;
  body?: string;
} | null {
  const trimmed = rawText.trim();
  const braceStart = trimmed.indexOf("{");
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  const candidate = jsonMatch
    ? jsonMatch[0]
    : braceStart >= 0
      ? trimmed.slice(braceStart)
      : trimmed;

  const normalized = escapeControlCharsInsideJsonStrings(candidate);
  const attempts = [candidate, normalized];
  if (normalized.startsWith("{") && !normalized.trimEnd().endsWith("}")) {
    attempts.push(`${normalized.trimEnd()}}`);
  }

  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt) as { subject?: unknown; body?: unknown };
      if (parsed && typeof parsed === "object") {
        return {
          subject: typeof parsed.subject === "string" ? parsed.subject : undefined,
          body: typeof parsed.body === "string" ? parsed.body : undefined,
        };
      }
    } catch {
      // Try next tolerant normalization pass.
    }
  }

  // Last-resort extraction if an open-weights model dropped quotes or braces near EOS.
  const fieldMatch = candidate.match(
    /"subject"\s*:\s*"([^"\n]+)"[\s\S]*?"body"\s*:\s*"([\s\S]*?)(?:"\s*\}?\s*$|$)/
  );
  if (fieldMatch) {
    return {
      subject: fieldMatch[1].replace(/\\n/g, " ").trim(),
      body: fieldMatch[2].replace(/\\n/g, "\n").trim(),
    };
  }
  return null;
}

export async function discoverFreeModels(): Promise<{
  models: FreeModelOption[];
  cfWorkersAiActive: boolean;
  dshLocalActive: boolean;
  ollamaActive: boolean;
}> {
  const models: FreeModelOption[] = [
    {
      id: "fact-grounded-deterministic",
      name: "Fact-Grounded Engine (Built-in)",
      provider: "grounded",
      openWeights: true,
      description: "Zero-latency deterministic synthesizer with sentence provenance",
    },
  ];

  // 1. Check direct Cloudflare Workers AI binding first, else edge URL probe
  const cfEnv = await getCloudflareBindings();
  const hasDirectAi = Boolean(cfEnv?.AI);
  const cfEdgeUrl = (
    (await getRuntimeEnv("CLOUDFLARE_EDGE_URL")) ||
    "https://commonground-web.vivektarnallya.workers.dev"
  ).replace(/\/$/, "");
  const cfHealth = hasDirectAi
    ? { ok: true, bindings: { workersAi: true } }
    : await probeJson<{ ok?: boolean; bindings?: { workersAi?: boolean } }>(
        `${cfEdgeUrl}/api/health`,
        1500
      );
  const cfWorkersAiActive = Boolean(cfHealth?.ok && cfHealth?.bindings?.workersAi);
  if (cfWorkersAiActive) {
    models.push({
      id: "@cf/meta/llama-3.1-8b-instruct-fast",
      name: "Llama 3.1 8B Fast (Cloudflare Workers AI)",
      provider: "cf-workers-ai",
      openWeights: true,
      description: "Free serverless edge inference on Cloudflare Workers AI",
    });
  }

  // Skip localhost loopback probes inside Cloudflare Workers runtime
  if (isWorkersRuntime()) {
    return {
      models,
      cfWorkersAiActive,
      dshLocalActive: false,
      ollamaActive: false,
    };
  }

  // 2. Check local Ollama (http://127.0.0.1:11434/api/tags)
  const ollamaUrl = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
  const ollamaRes = await probeJson<{ models?: { name: string }[] }>(
    `${ollamaUrl}/api/tags`,
    1200
  );
  const ollamaActive = Boolean(ollamaRes?.models?.length);
  if (ollamaRes?.models) {
    for (const m of ollamaRes.models.slice(0, 8)) {
      models.push({
        id: m.name,
        name: `${m.name} (Local Ollama)`,
        provider: "ollama",
        openWeights: true,
        description: "Free, unlimited local open-weights model via Ollama",
      });
    }
  }

  // 3. Check optional local DSH Our Free Model gateway (http://127.0.0.1:18899/v1/models)
  const dshUrl = process.env.DSH_FREE_MODEL_URL || "http://127.0.0.1:18899";
  const dshRes = await probeJson<{ data?: { id: string; name?: string }[] }>(
    `${dshUrl}/v1/models`,
    1000
  );
  const dshLocalActive = Boolean(dshRes?.data?.length);
  if (dshRes?.data) {
    for (const m of dshRes.data.slice(0, 8)) {
      models.push({
        id: m.id,
        name: `${m.name || m.id} (DSH Local)`,
        provider: "dsh-local",
        openWeights: true,
        description: "Local DSH gateway (127.0.0.1:18899)",
      });
    }
  }

  return {
    models,
    cfWorkersAiActive,
    dshLocalActive,
    ollamaActive,
  };
}

export async function callOpenAiCompatible(
  baseUrl: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 8000,
  maxTokens = 450
): Promise<{ text: string | null; statusCode?: number; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.35,
        max_tokens: maxTokens,
      }),
    });

    if (!res.ok) {
      let bodyDetail = "";
      try {
        bodyDetail = (await res.text()).slice(0, 180).trim();
      } catch {
        bodyDetail = "";
      }
      return {
        text: null,
        statusCode: res.status,
        error: `HTTP ${res.status}${res.statusText ? ` (${res.statusText})` : ""}${bodyDetail ? `: ${bodyDetail}` : ""}`,
      };
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content?.trim() || null;
    return { text: content, statusCode: res.status };
  } catch (err) {
    return {
      text: null,
      error: err instanceof Error ? err.message : "Request timed out",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runFreeModelCompletion(params: {
  provider: FreeProviderKind;
  modelId: string;
  systemPrompt: string;
  userPrompt: string;
  /** Output budget; defaults to 380 (enough for a short email). Capped at 1200. */
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<FreeCompletionResult> {
  const { provider, modelId, systemPrompt, userPrompt } = params;
  const maxTokens = Math.min(1200, params.maxTokens ?? 380);

  if (provider === "grounded") {
    return {
      text: null,
      usedProvider: "grounded",
      usedModel: "fact-grounded-deterministic",
      authLane: "local",
    };
  }

  if (provider === "cf-workers-ai") {
    const cfEnv = await getCloudflareBindings();
    const workersModel = modelId || "@cf/meta/llama-3.1-8b-instruct-fast";
    if (cfEnv?.AI) {
      try {
        const aiRes = await cfEnv.AI.run(workersModel, {
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          max_tokens: maxTokens,
          temperature: maxTokens > 380 ? 0 : 0.3,
        });
        const normalizedText =
          typeof aiRes?.response === "string"
            ? aiRes.response.trim()
            : aiRes?.response
              ? JSON.stringify(aiRes.response)
              : "";
        if (normalizedText) {
          return {
            text: normalizedText,
            usedProvider: "cf-workers-ai",
            usedModel: workersModel,
            authLane: "cloudflare-edge",
          };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Workers AI error";
        return {
          text: null,
          usedProvider: "grounded",
          usedModel: "fact-grounded-deterministic",
          fallbackReason: `Cloudflare Workers AI (${msg}) unavailable; fell back to Fact-Grounded Engine.`,
        };
      }
    }

    const cfEdgeUrl = (
      (await getRuntimeEnv("CLOUDFLARE_EDGE_URL")) ||
      "https://commonground-web.vivektarnallya.workers.dev"
    ).replace(/\/$/, "");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 12000);
    try {
      const res = await fetch(`${cfEdgeUrl}/api/ai/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ systemPrompt, userPrompt, model: workersModel, maxTokens }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          model?: string;
          response?: string | Record<string, unknown>;
        };
        const normalizedText =
          typeof data.response === "string"
            ? data.response.trim()
            : data.response
              ? JSON.stringify(data.response)
              : "";
        if (normalizedText) {
          return {
            text: normalizedText,
            usedProvider: "cf-workers-ai",
            usedModel: data.model || modelId || "@cf/meta/llama-3.1-8b-instruct-fast",
            authLane: "cloudflare-edge",
          };
        }
      }
      return {
        text: null,
        usedProvider: "grounded",
        usedModel: "fact-grounded-deterministic",
        fallbackReason: `Cloudflare Workers AI returned HTTP ${res.status}; fell back to Fact-Grounded Engine.`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "connection failed";
      return {
        text: null,
        usedProvider: "grounded",
        usedModel: "fact-grounded-deterministic",
        fallbackReason: `Cloudflare Workers AI (${msg}) unavailable; fell back to Fact-Grounded Engine.`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  if (provider === "dsh-local") {
    const dshUrl = process.env.DSH_FREE_MODEL_URL || "http://127.0.0.1:18899";
    const out = await callOpenAiCompatible(
      `${dshUrl}/v1`,
      modelId,
      systemPrompt,
      userPrompt,
      8000
    );
    if (out.text) {
      return {
        text: out.text,
        usedProvider: "dsh-local",
        usedModel: modelId,
        authLane: "local",
      };
    }
    return {
      text: null,
      usedProvider: "grounded",
      usedModel: "fact-grounded-deterministic",
      fallbackReason: `DSH local gateway unavailable (${out.error}); fell back to Fact-Grounded Engine.`,
    };
  }

  // Local Ollama open-weights inference
  const ollamaUrl = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${ollamaUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        stream: false,
        format: "json",
        think: false,
        options: {
          temperature: 0.35,
          num_predict: 260,
        },
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        message?: { content?: string };
        response?: string;
      };
      const text = (data.message?.content || data.response || "").trim();
      if (text) {
        return {
          text,
          usedProvider: "ollama",
          usedModel: modelId,
          authLane: "local",
        };
      }
    }
    return {
      text: null,
      usedProvider: "grounded",
      usedModel: "fact-grounded-deterministic",
      fallbackReason: `Local Ollama (${modelId}) returned HTTP ${res.status}; fell back to Fact-Grounded Engine.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "connection failed";
    return {
      text: null,
      usedProvider: "grounded",
      usedModel: "fact-grounded-deterministic",
      fallbackReason: `Local Ollama (${msg}) unavailable; fell back to Fact-Grounded Engine.`,
    };
  } finally {
    clearTimeout(timer);
  }
}
