// Numbers for the /admin dashboard. Protected by ADMIN_PASSWORD (sent as the x-admin-password header).
// Sources: Vapi's own call list (if VAPI_PRIVATE_KEY is set) + what Sema saved itself (lib/store).

import { timingSafeEqual } from "node:crypto";
import { readCounts, readList, storeIsPersistent } from "@/lib/store";

export const maxDuration = 20;

interface SavedCall {
  id: string;
  at: string;
  seconds: number;
  channel: string;
  caller: string;
  firstQuestion: string;
  summary: string;
  tools: string[];
  endedReason: string;
}

export async function GET(req: Request) {
  const password = process.env.ADMIN_PASSWORD ?? "";
  const given = req.headers.get("x-admin-password") ?? "";
  const ok =
    password.length >= 8 &&
    given.length === password.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(password));
  if (!ok) {
    return Response.json(
      { error: password.length >= 8 ? "Wrong password" : "Set ADMIN_PASSWORD (8+ characters) in Vercel first." },
      { status: 401 }
    );
  }

  const [saved, claims, tools, totals, vapi] = await Promise.all([
    readList<SavedCall>("calls", 500),
    readList<Record<string, unknown>>("claims", 50),
    readCounts("tools"),
    readCounts("totals"),
    vapiCalls(),
  ]);

  // Prefer Vapi's list (it has every call, even before this dashboard existed).
  const calls: SavedCall[] = vapi ?? saved;

  const byDay: Record<string, number> = {};
  for (let i = 13; i >= 0; i--) byDay[new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)] = 0;
  for (const c of calls) {
    const day = c.at.slice(0, 10);
    if (day in byDay) byDay[day]++;
  }

  const timed = calls.filter((c) => c.seconds > 0);
  // Voice tool use: counted from Vapi transcripts when we have them, else from Sema's own counters.
  // WhatsApp tool use (wa_*) always comes from Sema's counters.
  const toolCounts: Record<string, number> = {};
  if (vapi) {
    for (const c of vapi) for (const t of c.tools) toolCounts[t] = (toolCounts[t] ?? 0) + 1;
    for (const [k, v] of Object.entries(tools)) if (k.startsWith("wa_")) toolCounts[k] = v;
  } else {
    Object.assign(toolCounts, tools);
  }

  return Response.json({
    source: vapi ? "vapi" : "sema",
    persistent: storeIsPersistent,
    totals: {
      calls: calls.length,
      phoneCalls: calls.filter((c) => c.channel === "phone").length,
      webCalls: calls.filter((c) => c.channel !== "phone").length,
      whatsappMessages: totals.whatsapp_messages ?? 0,
      avgSeconds: timed.length ? Math.round(timed.reduce((s, c) => s + c.seconds, 0) / timed.length) : 0,
      totalMinutes: Math.round(timed.reduce((s, c) => s + c.seconds, 0) / 60),
    },
    byDay,
    tools: toolCounts,
    recentCalls: calls.slice(0, 25),
    claims: claims.slice(0, 15),
    setup: {
      voice: Boolean(process.env.VAPI_ASSISTANT_ID && process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY),
      vapiList: Boolean(process.env.VAPI_PRIVATE_KEY),
      search: Boolean(process.env.TAVILY_API_KEY),
      rumourCheck: Boolean(process.env.GEMINI_API_KEY && process.env.TAVILY_API_KEY),
      storage: storeIsPersistent,
      reminders: Boolean(process.env.QSTASH_TOKEN),
      email: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
      whatsapp: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_APP_SECRET),
      sms: Boolean((process.env.AT_API_KEY && process.env.AT_USERNAME) || process.env.TWILIO_ACCOUNT_SID),
      phoneNumber: Boolean(process.env.NEXT_PUBLIC_SEMA_PHONE),
    },
  });
}

/** Last 100 calls from Vapi. Docs: https://docs.vapi.ai/api-reference/calls/list */
async function vapiCalls(): Promise<SavedCall[] | null> {
  const key = process.env.VAPI_PRIVATE_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.vapi.ai/call?limit=100", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("admin: Vapi", res.status);
      return null;
    }
    type Msg = { role?: string; message?: string; toolCalls?: { function?: { name?: string } }[] };
    const list = (await res.json()) as {
      id: string;
      type?: string;
      createdAt?: string;
      startedAt?: string;
      endedAt?: string;
      endedReason?: string;
      customer?: { number?: string };
      analysis?: { summary?: string };
      messages?: Msg[];
      artifact?: { messages?: Msg[] };
    }[];
    return list.map((c) => {
      const msgs = c.artifact?.messages ?? c.messages ?? [];
      const seconds =
        c.startedAt && c.endedAt ? Math.max(0, Math.round((Date.parse(c.endedAt) - Date.parse(c.startedAt)) / 1000)) : 0;
      return {
        id: c.id,
        at: c.startedAt ?? c.createdAt ?? "",
        seconds,
        channel: c.type?.includes("Phone") ? "phone" : "web",
        caller: c.customer?.number ? `…${c.customer.number.slice(-3)}` : "web",
        firstQuestion: (msgs.find((m) => m.role === "user" && m.message)?.message ?? "").slice(0, 160),
        summary: (c.analysis?.summary ?? "").slice(0, 300),
        tools: msgs.flatMap((m) => (m.toolCalls ?? []).map((t) => t.function?.name ?? "")).filter(Boolean),
        endedReason: c.endedReason ?? "",
      };
    });
  } catch (e) {
    console.error("admin: Vapi", e instanceof Error ? e.name : e);
    return null;
  }
}
