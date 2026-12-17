// Sending SMS, WhatsApp and email. Every channel is optional:
// if its keys are missing we return { delivered: false } and the site shows a preview instead.

import nodemailer from "nodemailer";

export interface SendResult {
  delivered: boolean;
  channel: "africastalking" | "twilio" | "whatsapp" | "email" | "preview";
  error?: string;
}

/** "0712 345 678" / "254712345678" / "+254 712..." -> "+254712345678". Returns "" if it does not look like a phone number. */
export function normalisePhone(raw: string | undefined | null): string {
  const digits = String(raw ?? "").replace(/[^\d+]/g, "");
  if (/^\+\d{9,15}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `+254${digits.slice(1)}`;
  if (/^254\d{9}$/.test(digits)) return `+${digits}`;
  return "";
}

/** Only numbers in ALLOWED_NUMBERS may get SMS. Empty list = nobody (safe default). Use "*" to allow everyone. */
export function smsAllowed(to: string): boolean {
  const list = (process.env.ALLOWED_NUMBERS ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  if (list.includes("*")) return true;
  return list.map(normalisePhone).includes(to);
}

export async function sendSms(to: string, message: string): Promise<SendResult> {
  if (!to || !smsAllowed(to)) return { delivered: false, channel: "preview" };

  // 1. Africa's Talking (the sandbox is free; live SMS needs credit).
  const atKey = process.env.AT_API_KEY;
  const atUser = process.env.AT_USERNAME;
  if (atKey && atUser) {
    const sandbox = atUser === "sandbox";
    try {
      const form = new URLSearchParams({ username: atUser, to, message });
      if (process.env.AT_SENDER_ID) form.set("from", process.env.AT_SENDER_ID);
      const res = await fetch(
        `https://api.${sandbox ? "sandbox." : ""}africastalking.com/version1/messaging`,
        {
          method: "POST",
          headers: { apiKey: atKey, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
          body: form,
          signal: AbortSignal.timeout(6000),
        }
      );
      const ok = res.ok;
      if (!ok) console.error("sms: Africa's Talking", res.status, (await res.text()).slice(0, 200));
      return { delivered: ok, channel: "africastalking" };
    } catch (e) {
      return { delivered: false, channel: "africastalking", error: e instanceof Error ? e.name : "error" };
    }
  }

  // 2. Twilio.
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (sid && token && from) {
    try {
      const form = new URLSearchParams({ To: to, Body: message });
      form.set(from.startsWith("MG") ? "MessagingServiceSid" : "From", from);
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) console.error("sms: Twilio", res.status, (await res.text()).slice(0, 200));
      return { delivered: res.ok, channel: "twilio" };
    } catch (e) {
      return { delivered: false, channel: "twilio", error: e instanceof Error ? e.name : "error" };
    }
  }

  return { delivered: false, channel: "preview" };
}

/** WhatsApp Cloud API text message. Free inside the 24-hour reply window (first 1,000 a month). */
export async function sendWhatsApp(to: string, text: string): Promise<SendResult> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) return { delivered: false, channel: "preview" };
  try {
    const res = await fetch(`https://graph.facebook.com/v23.0/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: to.replace(/^\+/, ""),
        type: "text",
        text: { body: text.slice(0, 4000), preview_url: true },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("whatsapp: send", res.status, (await res.text()).slice(0, 300));
    return { delivered: res.ok, channel: "whatsapp" };
  } catch (e) {
    return { delivered: false, channel: "whatsapp", error: e instanceof Error ? e.name : "error" };
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isEmail(text: string): boolean {
  return EMAIL_RE.test(text);
}

/** Gmail with an app password (free, about 500 emails a day). */
export async function sendEmail(to: string, subject: string, body: string): Promise<SendResult> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return { delivered: false, channel: "preview" };
  try {
    const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
    await transport.sendMail({
      from: `"Sema AI" <${user}>`,
      to,
      subject,
      text: `${body}\n\n—\nSema AI · Msaidizi wako wa AI. Sema ni AI. Usishiriki PIN au nenosiri.`,
    });
    return { delivered: true, channel: "email" };
  } catch (e) {
    console.error("email:", e instanceof Error ? e.message : e);
    return { delivered: false, channel: "email", error: "send failed" };
  }
}
