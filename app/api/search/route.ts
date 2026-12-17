// Vapi tool: search_web(query) -> Tavily's short answer, trimmed for speech.
// Vapi format:   https://docs.vapi.ai/tools/custom-tools
// Tavily format: https://docs.tavily.com/documentation/api-reference/endpoint/search

import { connection } from "next/server";
import { isAuthorized, readToolCalls } from "@/lib/vapi";
import { tavilySearch, withKenya } from "@/lib/tavily";
import { bump } from "@/lib/store";

export const maxDuration = 10;

const TIMEOUT_MS = 5000;
const MAX_WORDS = 34; // "under 35 words"
const SORRY = "Samahani, sikupata habari hiyo sasa hivi.";

/** Warm-up: open this URL before the demo so the first real call is fast. */
export async function GET() {
  await connection(); // run on every request, never prerendered at build
  return new Response("ok");
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const calls = readToolCalls(body);

  const results = await Promise.all(
    calls.map(async (call) => {
      if (call.name !== "search_web") {
        return { toolCallId: call.id, error: `Unknown tool: ${call.name}` };
      }
      const query = String(call.args.query ?? "").trim();
      if (!query) return { toolCallId: call.id, result: SORRY };
      return { toolCallId: call.id, result: await searchWeb(query) };
    })
  );

  // Vapi ignores any status other than 200.
  return Response.json({ results });
}

async function searchWeb(query: string): Promise<string> {
  const found = await tavilySearch(withKenya(query), { timeoutMs: TIMEOUT_MS });
  if (found) void bump("tools", "search_web");
  return found?.answer ? trimWords(found.answer) : SORRY;
}

/** Keep under 35 words; end at the last full sentence that fits, if there is one. */
function trimWords(text: string): string {
  const words = text.split(" ");
  if (words.length <= MAX_WORDS) return text;
  const cut = words.slice(0, MAX_WORDS).join(" ");
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return lastStop > 0 ? cut.slice(0, lastStop + 1) : `${cut}.`;
}
