// Delayed reminders with Upstash QStash (free tier: 1,000 messages a day).
// QStash calls /api/reminders/fire after the delay, and that route sends the SMS or WhatsApp.
// Without QSTASH_TOKEN the reminder is only saved, and web callers get a browser notification instead.
// Docs: https://upstash.com/docs/qstash/api/publish

import { pushList } from "./store";

export interface Reminder {
  id: string;
  to: string; // +254... phone, or "" for web callers
  channel: "sms" | "whatsapp" | "web";
  message: string;
  dueAt: string; // ISO time
}

export async function scheduleReminder(r: Reminder, minutes: number): Promise<{ scheduled: boolean }> {
  await pushList("reminders", r, 500);

  const token = process.env.QSTASH_TOKEN;
  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  const secret = process.env.VAPI_SERVER_SECRET;
  if (!token || !appUrl || !secret || r.channel === "web") return { scheduled: false };

  const base = (process.env.QSTASH_URL ?? "https://qstash.upstash.io").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/v2/publish/${appUrl}/api/reminders/fire`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Upstash-Delay": `${Math.max(1, Math.round(minutes))}m`,
        "Upstash-Retries": "2",
        "Upstash-Forward-X-Reminder-Secret": secret,
      },
      body: JSON.stringify(r),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("reminder: QStash", res.status, (await res.text()).slice(0, 200));
    return { scheduled: res.ok };
  } catch (e) {
    console.error("reminder:", e instanceof Error ? e.name : e);
    return { scheduled: false };
  }
}
