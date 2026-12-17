// Called by QStash when a reminder is due. Sends it by WhatsApp or SMS.

import { timingSafeEqual } from "node:crypto";
import type { Reminder } from "@/lib/reminders";
import { sendSms, sendWhatsApp } from "@/lib/messaging";
import { bump } from "@/lib/store";

export const maxDuration = 15;

export async function POST(req: Request) {
  const secret = process.env.VAPI_SERVER_SECRET ?? "";
  const given = req.headers.get("x-reminder-secret") ?? "";
  const ok =
    secret.length > 0 &&
    given.length === secret.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const r = (await req.json().catch(() => null)) as Reminder | null;
  if (!r?.to || !r.message) return Response.json({ ok: false, error: "Bad reminder" });

  const text = `⏰ Sema: ${r.message}`;
  const sent = r.channel === "whatsapp" ? await sendWhatsApp(r.to, text) : await sendSms(r.to, text);
  if (sent.delivered) await bump("tools", "reminder_delivered");
  return Response.json({ ok: true, delivered: sent.delivered });
}
