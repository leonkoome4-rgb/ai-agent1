// Rumour check: live web search (Tavily) + a judge (Gemini).
// Returns a verdict, a one-line reason, a confidence and the sites it used.

import type { Verdict } from "./actions";
import { geminiJson } from "./gemini";
import { siteName, tavilySearch, withKenya } from "./tavily";

export interface FactCheck {
  verdict: Verdict;
  reason: string;
  confidence: number;
  sources: string[];
}

const SYSTEM = `You fact-check claims for ordinary people in Kenya. Use ONLY the search results given.
Reply with JSON: {"verdict": "TRUE" | "FALSE" | "UNPROVEN" | "SCAM", "reason": string, "confidence": number, "sources": string[]}
- verdict SCAM: any offer that asks for money, a PIN, an M-Pesa code, a "registration fee", or promises quick riches or prizes.
- verdict UNPROVEN: the results do not clearly settle it, or they disagree.
- reason: ONE short, simple sentence (under 25 words) a farmer could understand. No links.
- confidence: 0 to 100. Use under 60 when the results are thin.
- sources: up to 3 site names you relied on, e.g. "who.int", "health.go.ke". Prefer official and health bodies.
Never invent facts that are not in the results.`;

export async function checkClaim(claim: string): Promise<FactCheck | null> {
  const found = await tavilySearch(withKenya(`Is it true: ${claim}`), { depth: "basic", maxResults: 4, timeoutMs: 6000 });
  if (!found || (found.hits.length === 0 && !found.answer)) return null;

  const context = [
    found.answer && `Search summary: ${found.answer}`,
    ...found.hits.map((h, i) => `[${i + 1}] ${siteName(h.url)} — ${h.title}\n${h.content}`),
  ]
    .filter(Boolean)
    .join("\n\n");

  const judged = await geminiJson<Partial<FactCheck>>({
    system: SYSTEM,
    prompt: `Claim: ${claim}\n\nSearch results:\n${context}`,
    maxTokens: 300,
    timeoutMs: 6000,
  });

  const fallbackSources = found.hits.map((h) => siteName(h.url)).slice(0, 3);

  if (!judged) {
    // Gemini is down: be careful and say we are not sure, but still share what search found.
    return {
      verdict: "UNPROVEN",
      reason: found.answer ? trim(found.answer, 25) : "I could not confirm this.",
      confidence: 40,
      sources: fallbackSources,
    };
  }

  const verdict = (["TRUE", "FALSE", "UNPROVEN", "SCAM"] as const).includes(judged.verdict as Verdict)
    ? (judged.verdict as Verdict)
    : "UNPROVEN";
  return {
    verdict,
    reason: trim(String(judged.reason ?? ""), 30) || "I could not confirm this.",
    confidence: Math.max(0, Math.min(100, Math.round(Number(judged.confidence) || 50))),
    sources: (Array.isArray(judged.sources) && judged.sources.length ? judged.sources.map(String) : fallbackSources).slice(0, 3),
  };
}

function trim(text: string, maxWords: number): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  return words.length <= maxWords ? words.join(" ") : `${words.slice(0, maxWords).join(" ")}…`;
}
