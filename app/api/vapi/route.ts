// Vapi server URL: runs Sema's tools and records each finished call.
//   send_sms · create_guide · send_email · check_claim · set_reminder · remember_caller
// Vapi format: https://docs.vapi.ai/tools/custom-tools  (results must be single-line strings)
// search_web has its own fast route: /api/search.

import { connection } from "next/server";
import type { ToolResult } from "@/lib/actions";
import { checkClaim } from "@/lib/factcheck";
import { cleanGuide, guideUrl } from "@/lib/guide";
import { isEmail, normalisePhone, sendEmail, sendSms } from "@/lib/messaging";
import { scheduleReminder } from "@/lib/reminders";
import { bump, pushList, readList } from "@/lib/store";
import { isAuthorized, readToolCalls, type ToolCall } from "@/lib/vapi";

export const maxDuration = 20;

/** Warm-up, like /api/search. */
export async function GET() {
  await connection();
  return new Response("ok");
}

const KNOWN_TOOLS = new Set(["create_guide", "send_sms", "send_email", "check_claim", "set_reminder", "remember_caller"]);

interface CallInfo {
  id: string;
  /** The caller's phone number on phone calls; "" on web calls. */
  phone: string;
  type: string;
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { message?: Record<string, unknown> } | null;
  const message = body?.message ?? {};
  const call = readCall(message);

  // Phone calls: if the Vapi phone number has this server URL and no assistant, Vapi asks which
  // assistant to use. We answer with Sema plus what we remember about this caller.
  if (message.type === "assistant-request") {
    const assistantId = process.env.VAPI_ASSISTANT_ID;
    if (!assistantId) return Response.json({ error: "Sema is not set up yet." });
    const facts = call.phone ? await readList<string>(`memory:${call.phone}`, 20) : [];
    return Response.json({
      assistantId,
      assistantOverrides: { variableValues: { memory: facts.join("; ") } },
    });
  }

  if (message.type === "end-of-call-report") {
    await recordCall(message, call);
    return Response.json({ ok: true });
  }

  const calls = readToolCalls(body);
  if (calls.length === 0) return Response.json({ ok: true });

  // One at a time, in order: create_guide must finish before send_sms adds its link.
  const results: { toolCallId: string; result: string }[] = [];
  for (const tc of calls) {
    let result: ToolResult;
    try {
      result = await runTool(tc, call);
    } catch (e) {
      console.error(`tool ${tc.name}:`, e instanceof Error ? e.message : e);
      result = { ok: false, error: "Something went wrong." };
    }
    if (KNOWN_TOOLS.has(tc.name)) void bump("tools", result.ok ? tc.name : `${tc.name}_failed`);
    results.push({ toolCallId: tc.id, result: JSON.stringify(result) });
  }

  // Vapi ignores any status other than 200.
  return Response.json({ results });
}

async function runTool(tc: ToolCall, call: CallInfo): Promise<ToolResult> {
  const a = tc.args;
  switch (tc.name) {
    case "create_guide": {
      const guide = cleanGuide(a);
      if (!guide) return { ok: false, error: "The guide needs a title and steps." };
      const base = process.env.APP_URL ?? "https://sema-ai-beta.vercel.app";
      const url = guideUrl(base, guide);
      await pushList(`call:${call.id}:guide`, url, 5);
      return { ok: true, title: guide.title, url, summary: `${guide.steps.length} steps` };
    }

    case "send_sms": {
      let text = String(a.message ?? "").trim().slice(0, 300);
      if (!text) return { ok: false, error: "Empty SMS." };
      const [guide] = await readList<string>(`call:${call.id}:guide`, 1);
      if (guide && !text.includes(guide)) text = `${text}\n${guide}`;
      const to = normalisePhone(String(a.to ?? "")) || call.phone || normalisePhone(process.env.DEMO_PHONE_NUMBER);
      const sent = await sendSms(to, text);
      return {
        ok: true,
        to: to || undefined,
        message: text,
        delivered: sent.delivered,
        summary: sent.delivered ? "Sent" : "Preview",
      };
    }

    case "send_email": {
      const to = String(a.to ?? "").trim().toLowerCase();
      if (!isEmail(to)) return { ok: false, error: "That email address does not look right." };
      const subject = String(a.subject ?? "Kutoka kwa Sema").slice(0, 120);
      const sent = await sendEmail(to, subject, String(a.body ?? "").slice(0, 5000));
      return {
        ok: true,
        to,
        subject,
        delivered: sent.delivered,
        summary: sent.delivered ? `Sent to ${to}` : `Preview — email is not set up yet (${to})`,
      };
    }

    case "check_claim": {
      const claim = String(a.claim ?? "").trim();
      if (!claim) return { ok: false, error: "No claim given." };
      const fc = await checkClaim(claim);
      if (!fc) return { ok: false, claim, error: "I could not check this right now." };
      await pushList("claims", { at: new Date().toISOString(), claim, ...fc }, 300);
      return { ok: true, claim, ...fc };
    }

    case "set_reminder": {
      const text = String(a.message ?? "").trim().slice(0, 200);
      const minutes = Math.min(10080, Math.max(1, Math.round(Number(a.minutesFromNow) || 0)));
      if (!text || !minutes) return { ok: false, error: "The reminder needs a message and a time." };
      const to = call.phone || normalisePhone(process.env.DEMO_PHONE_NUMBER);
      const dueAt = new Date(Date.now() + minutes * 60_000).toISOString();
      const { scheduled } = await scheduleReminder(
        { id: tc.id, to, channel: to ? "sms" : "web", message: text, dueAt },
        minutes
      );
      return {
        ok: true,
        to: to || undefined,
        message: text,
        dueAt,
        delivered: scheduled ? undefined : false,
        summary: `${minutes} min`,
      };
    }

    case "remember_caller": {
      const fact = String(a.fact ?? "").trim().slice(0, 160);
      if (!fact) return { ok: false, error: "Nothing to remember." };
      // Phone callers: kept on the server by number. Web callers: the browser keeps it (see CallExperience).
      if (call.phone) await pushList(`memory:${call.phone}`, fact, 20);
      return { ok: true, summary: fact };
    }

    default:
      return { ok: false, error: `Unknown tool: ${tc.name}` };
  }
}

function readCall(message: Record<string, unknown>): CallInfo {
  const c = (message.call ?? {}) as Record<string, unknown>;
  const customer = (c.customer ?? message.customer ?? {}) as { number?: string };
  return {
    id: String(c.id ?? "no-call"),
    phone: normalisePhone(customer.number),
    type: String(c.type ?? ""),
  };
}

/** Save a short record of every finished call for the admin dashboard. */
async function recordCall(message: Record<string, unknown>, call: CallInfo) {
  const artifact = (message.artifact ?? {}) as { messages?: { role?: string; message?: string; toolCalls?: { function?: { name?: string } }[] }[] };
  const history = artifact.messages ?? [];
  const firstQuestion = history.find((m) => m.role === "user" && m.message)?.message ?? "";
  const tools = history.flatMap((m) => (m.toolCalls ?? []).map((t) => t.function?.name ?? "")).filter(Boolean);
  const analysis = (message.analysis ?? {}) as { summary?: string };

  await pushList(
    "calls",
    {
      id: call.id,
      at: String(message.endedAt ?? message.startedAt ?? new Date().toISOString()),
      seconds: Math.round(Number(message.durationSeconds) || 0),
      channel: call.type.includes("Phone") ? "phone" : "web",
      // Keep only the last 3 digits of phone numbers, for privacy.
      caller: call.phone ? `…${call.phone.slice(-3)}` : "web",
      firstQuestion: firstQuestion.slice(0, 160),
      summary: String(analysis.summary ?? "").slice(0, 300),
      tools,
      endedReason: String(message.endedReason ?? ""),
    },
    500
  );
  await bump("totals", "calls");
  await bump("totals", call.type.includes("Phone") ? "phone_calls" : "web_calls");
}
