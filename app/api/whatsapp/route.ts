// WhatsApp Cloud API webhook (free: Meta for Developers → WhatsApp → API Setup).
//   GET  = Meta checks the webhook (hub.challenge).
//   POST = new messages. We answer 200 at once and reply in the background.
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks

import { createHmac, timingSafeEqual } from "node:crypto";
import { after, connection } from "next/server";
import { sendWhatsApp } from "@/lib/messaging";
import { bump, pushList, readList } from "@/lib/store";
import { replyToText } from "@/lib/textAgent";

export const maxDuration = 30;

export async function GET(req: Request) {
  await connection();
  const url = new URL(req.url);
  const verify = process.env.WHATSAPP_VERIFY_TOKEN;
  if (
    verify &&
    url.searchParams.get("hub.mode") === "subscribe" &&
    url.searchParams.get("hub.verify_token") === verify
  ) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

interface WaMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
}

export async function POST(req: Request) {
  const raw = await req.text();

  // Only Meta knows the app secret, so this proves the message is real.
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return new Response("Not set up", { status: 503 });
  const given = req.headers.get("x-hub-signature-256") ?? "";
  const expected = `sha256=${createHmac("sha256", appSecret).update(raw).digest("hex")}`;
  if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return new Response("Bad signature", { status: 401 });
  }

  let body: { entry?: { changes?: { value?: { messages?: WaMessage[] } }[] }[] };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("ok");
  }

  const messages = (body.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));

  after(async () => {
    for (const m of messages) {
      if (!m.id || !m.from) continue;
      // Meta can send the same message twice. Skip ones we have seen.
      const seen = await readList<string>("wa:seen", 200);
      if (seen.includes(m.id)) continue;
      await pushList("wa:seen", m.id, 200);

      const phone = `+${m.from.replace(/\D/g, "")}`;
      await bump("totals", "whatsapp_messages");

      let reply: string;
      if (m.type === "text" && m.text?.body?.trim()) {
        reply = await replyToText(phone, m.text.body.trim().slice(0, 2000));
      } else {
        reply =
          "Samahani, kwa sasa ninaelewa maandishi tu. Tafadhali andika swali lako. ✍️\n(Sorry, for now I only understand text. Please type your question.)";
      }
      await sendWhatsApp(phone, reply);
    }
  });

  // Meta retries anything that is not 200, so always say ok.
  return new Response("ok");
}
