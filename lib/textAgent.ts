// Sema by text (WhatsApp). Same personality and safety rules as the voice agent,
// with the same tools: web search, rumour check, reminders and memory.

import { checkClaim } from "./factcheck";
import { gemini, geminiJson } from "./gemini";
import { scheduleReminder } from "./reminders";
import { bump, clearList, pushList, readList } from "./store";
import { siteName, tavilySearch, withKenya } from "./tavily";

const PERSONA = `You are Sema, a friendly AI helper for people in Kenya, now chatting by WhatsApp. Many people live in rural areas and may not read well.
- Reply in the same language the person writes in: Kiswahili, English, Sheng, Gikuyu, Dholuo, Kalenjin, Luhya, Kamba or any other. Use simple words.
- Keep replies short: at most 5 short lines. Use simple numbered steps when giving steps, and 1–3 emojis to help people who read slowly.
- You are an AI. Never pretend to be human.
- Health: you are NOT a doctor. Give first steps and danger signs, then advise the nearest clinic. Emergencies (trouble breathing, heavy bleeding, unconscious, chest pain, seizure, a baby or pregnant woman in danger): tell them to call 999 or 112 now.
- Animals and crops: first steps, then a vet or agro-vet. Never give medicine doses.
- Never invent phone numbers, prices, clinic names, doses or facts. If you do not know, say so.
- Never ask for or store PINs, passwords, ID numbers or M-Pesa codes.`;

const PLANNER = `${PERSONA}

Decide what to do with the new message. Reply ONLY with JSON:
{
  "action": "answer" | "search" | "check_claim",
  "query": string,          // for search: the question; for check_claim: the claim in one English sentence
  "reply": string,          // for "answer": your full reply to the person
  "remember": string,       // optional: ONE short English fact they shared about themselves (name, place, crops, animals, language). "" if none.
  "reminder": { "message": string, "minutes": number } | null   // only if they asked to be reminded
}
Use "check_claim" for any "is it true?", rumour, health claim or money offer. Use "search" for news, today's prices, weather, results, opening hours or anything that changes. Otherwise "answer".`;

interface Plan {
  action?: "answer" | "search" | "check_claim";
  query?: string;
  reply?: string;
  remember?: string;
  reminder?: { message?: string; minutes?: number } | null;
}

interface Turn {
  role: "user" | "model";
  text: string;
}

const SORRY = "Samahani, kuna tatizo kidogo. Tafadhali jaribu tena baada ya muda mfupi. 🙏";

export async function replyToText(phone: string, text: string): Promise<string> {
  const historyKey = `wa:${phone}:history`;
  const memoryKey = `memory:${phone}`;
  const [historyNewestFirst, facts] = await Promise.all([readList<Turn>(historyKey, 10), readList<string>(memoryKey, 20)]);
  const history = historyNewestFirst.reverse();
  const memoryLine = facts.length ? `\nWhat you remember about this person: ${facts.join("; ")}` : "";

  if (/^(nisahau|forget me|futa)\b/i.test(text.trim())) {
    await Promise.all([clearList(memoryKey), clearList(historyKey)]);
    return "Sawa. Nimesahau ulichoniambia. 👍";
  }

  const plan = await geminiJson<Plan>({
    system: PLANNER + memoryLine,
    history,
    prompt: text,
    maxTokens: 700,
    timeoutMs: 9000,
  });
  if (!plan) return SORRY;

  let reply = String(plan.reply ?? "").trim();

  if (plan.action === "check_claim" && plan.query) {
    const fc = await checkClaim(plan.query);
    void bump("tools", "wa_check_claim");
    if (fc) {
      const label = { TRUE: "✅ KWELI / TRUE", FALSE: "❌ SI KWELI / FALSE", UNPROVEN: "❓ HAIJATHIBITISHWA / UNPROVEN", SCAM: "🚨 UTAPELI / SCAM" }[fc.verdict];
      const facts = `Verdict: ${fc.verdict}. Reason: ${fc.reason}. Confidence: ${fc.confidence}%. Sources: ${fc.sources.join(", ")}.`;
      const said = await gemini({
        system: PERSONA,
        history,
        prompt: `The person wrote: "${text}"\nA fact check found: ${facts}\nExplain this to them in their language in at most 3 short lines. If SCAM, warn them never to send money or share a PIN.`,
        maxTokens: 300,
      });
      reply = `${label}\n${said ?? fc.reason}\n📚 ${fc.sources.join(", ")}`;
      await pushList("claims", { at: new Date().toISOString(), claim: plan.query, ...fc, channel: "whatsapp" }, 300);
    }
  }

  if (plan.action === "search" && plan.query) {
    const found = await tavilySearch(withKenya(plan.query), { depth: "basic", maxResults: 3, timeoutMs: 6000 });
    void bump("tools", "wa_search");
    if (found) {
      const context = [found.answer, ...found.hits.map((h) => `${siteName(h.url)}: ${h.content}`)].filter(Boolean).join("\n");
      const said = await gemini({
        system: PERSONA,
        history,
        prompt: `The person wrote: "${text}"\nWeb results:\n${context}\nAnswer them in their language in at most 4 short lines, using only these results. End with "📚" and one source site name.`,
        maxTokens: 400,
      });
      if (said) reply = said;
    }
  }

  if (plan.remember?.trim()) {
    await pushList(memoryKey, plan.remember.trim().slice(0, 160), 20);
    void bump("tools", "wa_remember");
  }

  const minutes = Math.round(Number(plan.reminder?.minutes) || 0);
  if (plan.reminder?.message && minutes > 0) {
    const r = await scheduleReminder(
      {
        id: `wa-${Date.now()}`,
        to: phone,
        channel: "whatsapp",
        message: plan.reminder.message.slice(0, 200),
        dueAt: new Date(Date.now() + minutes * 60_000).toISOString(),
      },
      Math.min(minutes, 10080)
    );
    void bump("tools", "wa_reminder");
    if (!r.scheduled) reply += "\n(⏰ Vikumbusho bado havijawashwa. / Reminders are not switched on yet.)";
  }

  if (!reply) reply = SORRY;

  await pushList(historyKey, { role: "user", text: text.slice(0, 1000) }, 10);
  await pushList(historyKey, { role: "model", text: reply.slice(0, 1000) }, 10);
  return reply;
}
