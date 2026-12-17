// Google Gemini, called directly (free tier from aistudio.google.com/apikey).
// Used by the rumour check and the WhatsApp chat. The voice model is set on Vapi instead.
// Docs: https://ai.google.dev/api/generate-content


// Tried in order. Model names change often, so set GEMINI_MODEL to pin one.
const MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
].filter(Boolean) as string[];

let workingModel: string | null = null;

export interface GeminiOptions {
  system: string;
  /** Older turns first. */
  history?: { role: "user" | "model"; text: string }[];
  prompt: string;
  json?: boolean;
  maxTokens?: number;
  timeoutMs?: number;
}

/** Returns the model's text, or null if every model failed. */
export async function gemini(opts: GeminiOptions): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;

  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [
      ...(opts.history ?? []).map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
      { role: "user", parts: [{ text: opts.prompt }] },
    ],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: opts.maxTokens ?? 600,
      ...(opts.json ? { responseMimeType: "application/json" } : {}),
    },
  };

  const models = workingModel ? [workingModel, ...MODELS.filter((m) => m !== workingModel)] : MODELS;
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
        }
      );
      if (res.status === 404 || res.status === 400) {
        console.warn(`gemini: model ${model} not available (${res.status})`);
        continue;
      }
      if (!res.ok) {
        console.error("gemini:", model, res.status, (await res.text()).slice(0, 200));
        continue;
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
      if (text) {
        workingModel = model;
        return text;
      }
    } catch (e) {
      console.error("gemini:", model, e instanceof Error ? e.name : e);
    }
  }
  return null;
}

/** Ask for JSON and parse it. Returns null on any failure. */
export async function geminiJson<T>(opts: Omit<GeminiOptions, "json">): Promise<T | null> {
  const text = await gemini({ ...opts, json: true });
  if (!text) return null;
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as T;
  } catch {
    return null;
  }
}
