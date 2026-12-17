"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { decodeGuide, type Guide } from "@/lib/guide";

const WORDS = {
  sw: { listen: "Sikiliza", stop: "Simamisha", step: "Hatua", missing: "Mwongozo huu haupatikani. Tafadhali muulize Sema tena.", back: "Ongea na Sema", ai: "Sema ni AI. Kwa dharura piga 999 au 112." },
  en: { listen: "Listen", stop: "Stop", step: "Step", missing: "This guide could not be opened. Please ask Sema again.", back: "Talk to Sema", ai: "Sema is an AI. In an emergency call 999 or 112." },
} as const;

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export default function GuideView() {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => null);
  const guide: Guide | null | undefined = hash === null ? undefined : decodeGuide(hash);
  const [speaking, setSpeaking] = useState<number | "all" | null>(null);

  const words = WORDS[guide?.language === "en" ? "en" : "sw"];

  useEffect(() => {
    if (guide) document.documentElement.lang = guide.language === "en" ? "en" : "sw";
    return () => window.speechSynthesis?.cancel();
  }, [guide]);

  function speak(text: string, which: number | "all") {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    if (speaking === which) {
      setSpeaking(null);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    const lang = guide?.language === "en" ? "en" : "sw";
    u.lang = lang === "sw" ? "sw-KE" : "en-KE";
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.rate = 0.9;
    u.onend = () => setSpeaking(null);
    u.onerror = () => setSpeaking(null);
    setSpeaking(which);
    synth.speak(u);
  }

  if (guide === undefined) return <main className="min-h-screen bg-paper" />;

  return (
    <main className="min-h-screen bg-paper">
      <header className="on-dark bg-earth text-sand">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-5 py-4">
          <Link href="/" className="font-marker text-2xl">
            Sema
          </Link>
          {guide && (
            <button
              type="button"
              onClick={() => speak(`${guide.title}. ${guide.steps.map((s, i) => `${words.step} ${i + 1}. ${s.text}`).join(" ")}`, "all")}
              className="flex min-h-12 items-center gap-2 rounded-full bg-gold px-5 text-lg font-bold text-earth"
            >
              <SpeakerIcon />
              {speaking === "all" ? words.stop : words.listen}
            </button>
          )}
        </div>
        <div aria-hidden className="kitenge h-3" />
      </header>

      <div className="mx-auto max-w-2xl px-5 py-8">
        {!guide ? (
          <p role="alert" className="rounded-xl border border-line bg-surface p-6 text-xl">
            {words.missing}
          </p>
        ) : (
          <>
            <h1 className="font-marker text-4xl leading-tight text-clay-ink">{guide.title}</h1>
            <ol className="mt-8 grid gap-4">
              {guide.steps.map((s, i) => (
                <li key={i} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
                  <span aria-hidden className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gold-light text-5xl">
                    {s.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold uppercase tracking-wide text-muted">
                      {words.step} {i + 1}
                    </p>
                    <p className="text-2xl leading-snug">{s.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speak(s.text, i)}
                    aria-label={`${words.listen}: ${words.step} ${i + 1}`}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-clay text-white"
                  >
                    {speaking === i ? <StopIcon /> : <SpeakerIcon />}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}

        <p className="mt-10 text-center">
          <Link href="/#call" className="inline-flex min-h-12 items-center rounded-full bg-clay px-6 text-lg font-bold text-white">
            {words.back}
          </Link>
        </p>
        <p className="mt-6 text-center text-muted">{words.ai}</p>
      </div>
    </main>
  );
}

function SpeakerIcon() {
  return (
    <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
      <path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}
