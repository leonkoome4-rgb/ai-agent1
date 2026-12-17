// Picture guides live entirely in the link: /guide#<data>.
// No database needed, and the link keeps working forever.

export type GuideLang = "sw" | "en" | "sheng";

export interface GuideStep {
  text: string;
  icon: string;
}

export interface Guide {
  title: string;
  language: GuideLang;
  steps: GuideStep[];
}

/** Short keys keep the link short: { t, l, s: [[icon, text], ...] } */
type Packed = { t: string; l: GuideLang; s: [string, string][] };

export function cleanGuide(raw: Record<string, unknown>): Guide | null {
  const title = String(raw.title ?? "").trim().slice(0, 80);
  const language = (["sw", "en", "sheng"].includes(String(raw.language)) ? raw.language : "sw") as GuideLang;
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .map((s) => {
      const step = (s ?? {}) as Record<string, unknown>;
      return {
        text: String(step.text ?? "").trim().slice(0, 140),
        icon: String(step.icon ?? "").trim().slice(0, 8) || "👉",
      };
    })
    .filter((s) => s.text)
    .slice(0, 8);
  if (!title || steps.length === 0) return null;
  return { title, language, steps };
}

export function encodeGuide(g: Guide): string {
  const packed: Packed = { t: g.title, l: g.language, s: g.steps.map((s) => [s.icon, s.text]) };
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeGuide(data: string): Guide | null {
  try {
    const b64 = data.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes)) as Packed;
    return cleanGuide({ title: p.t, language: p.l, steps: (p.s ?? []).map(([icon, text]) => ({ icon, text })) });
  } catch {
    return null;
  }
}

export function guideUrl(base: string, g: Guide): string {
  return `${base.replace(/\/$/, "")}/guide#${encodeGuide(g)}`;
}
