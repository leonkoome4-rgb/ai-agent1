"use client";

import { useEffect, useState } from "react";
import { STRINGS, type Lang, type Strings } from "@/lib/i18n";
import CallExperience from "./CallExperience";
import Stories from "./Stories";
import InstallButton from "./InstallButton";

const LANGS: { id: Lang; label: string }[] = [
  { id: "sw", label: "Kiswahili" },
  { id: "en", label: "English" },
];

export default function SemaApp({
  phone,
  whatsapp,
  assistantId,
}: {
  phone?: string;
  whatsapp?: string;
  assistantId?: string;
}) {
  const [lang, setLang] = useState<Lang>("sw");
  const t = STRINGS[lang];

  // Screen readers use this to pick the right voice.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <>
      <a
        href="#call"
        className="sr-only z-50 rounded-md bg-clay px-4 py-2 font-bold text-white focus:not-sr-only focus:absolute focus:left-3 focus:top-3"
      >
        {t.talk}
      </a>

      <header className="on-dark bg-earth text-sand">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <p className="flex items-center gap-2.5">
            <Logo />
            <span className="font-marker text-2xl tracking-wide">Sema</span>
          </p>
          <div role="group" aria-label={t.langGroup} className="flex rounded-full border border-sand/25 p-1">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                lang={l.id}
                aria-pressed={lang === l.id}
                onClick={() => setLang(l.id)}
                className={`min-h-11 rounded-full px-3 text-sm font-bold transition-colors sm:px-4 sm:text-base ${
                  lang === l.id ? "bg-gold text-earth" : "text-sand/90 hover:text-sand"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        <Hero t={t} whatsapp={whatsapp} />
        <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
          <CallExperience t={t} lang={lang} phone={phone} assistantId={assistantId} />
        </div>
        <HowItWorks t={t} />
        <Stories lang={lang} t={t} />
      </main>

      <footer className="on-dark bg-earth text-sand">
        <div aria-hidden className="kitenge h-4" />
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-bold">{t.footerAi}</p>
            <p className="mt-1 text-sand/85">{t.footerEmergency}</p>
          </div>
          <p className="-rotate-3 font-hand text-3xl text-gold">{t.thanks}</p>
        </div>
      </footer>
    </>
  );
}

/** Dark sky, a rising sun, hills and acacia trees. The words sit in the dark part, for contrast. */
function Hero({ t, whatsapp }: { t: Strings; whatsapp?: string }) {
  return (
    <section className="on-dark sunset relative overflow-hidden text-sand">
      <div className="relative z-10 mx-auto max-w-6xl px-5 pb-4 pt-10 sm:pb-6 sm:pt-16">
        <h1 className="drop max-w-3xl font-marker text-4xl leading-tight sm:text-6xl">
          <span className="relative inline-block">
            {t.tagline}
            <svg
              aria-hidden
              className="draw-now absolute -bottom-3 left-0 h-4 w-full"
              viewBox="0 0 300 12"
              preserveAspectRatio="none"
            >
              <path
                d="M3 8 C 60 2, 120 11, 180 6 S 270 3, 297 7"
                pathLength={1}
                fill="none"
                stroke="#E2A43A"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </h1>
        <p className="rise mt-6 max-w-xl text-lg leading-relaxed text-sand/90" style={{ animationDelay: "0.3s" }}>
          {t.intro}
        </p>
        <p
          className="pop mt-4 inline-block font-hand text-3xl text-gold"
          style={{ ["--tilt" as string]: "-3deg", animationDelay: "0.9s", animationFillMode: "both" }}
        >
          {t.heroNote} <span aria-hidden>↓</span>
        </p>
        <div className="rise mt-5 flex flex-wrap items-center gap-3" style={{ animationDelay: "0.6s" }}>
          {whatsapp && <WhatsAppLink number={whatsapp} label={t.whatsapp} />}
          <InstallButton label={t.install} done={t.installDone} />
        </div>
        {whatsapp && <p className="mt-2 max-w-xl text-base text-sand/80">{t.whatsappNote}</p>}
      </div>
      <Savanna />
      <div aria-hidden className="kitenge h-4" />
    </section>
  );
}

function WhatsAppLink({ number, label }: { number: string; label: string }) {
  const digits = number.replace(/\D/g, "");
  return (
    <a
      href={`https://wa.me/${digits}?text=${encodeURIComponent("Habari Sema!")}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#1f8f4e] px-5 text-base font-bold text-white hover:bg-[#187a41]"
    >
      <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3z" />
      </svg>
      {label}
    </a>
  );
}

/** Three simple steps with big icons. */
function HowItWorks({ t }: { t: Strings }) {
  return (
    <section aria-labelledby="how-title" className="border-t border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <h2 id="how-title" className="font-hand text-4xl text-clay-ink">
          {t.howTitle}
        </h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {t.howSteps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gold-light text-4xl">
                {s.icon}
              </span>
              <div>
                <p className="text-sm font-bold text-muted">{i + 1}</p>
                <h3 className="text-xl font-bold">{s.title}</h3>
                <p className="mt-1 text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Savanna() {
  const tree = "M-3 0 L-2 -38 L-20 -60 L-16 -62 L0 -44 L14 -66 L18 -63 L3 -40 L4 0z";
  return (
    <svg
      aria-hidden
      className="-mt-6 block h-32 w-full sm:-mt-10 sm:h-48"
      viewBox="0 0 1200 200"
      preserveAspectRatio="xMidYMax slice"
    >
      <defs>
        <radialGradient id="sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F6C66B" />
          <stop offset="70%" stopColor="#E2A43A" />
          <stop offset="100%" stopColor="#D9822F" />
        </radialGradient>
      </defs>
      <g className="sun">
        <circle cx="880" cy="200" r="120" fill="url(#sun)" />
      </g>
      <path d="M0 160 C 200 120, 380 150, 560 132 S 900 110, 1200 140 V200 H0z" fill="#4a2010" />
      <path d="M0 182 C 260 160, 520 186, 760 168 S 1050 160, 1200 176 V200 H0z" fill="#24130C" />
      <g fill="#24130C">
        <g transform="translate(250 178) scale(1.3)">
          <path d={tree} />
          <ellipse cx="-14" cy="-64" rx="40" ry="8" />
          <ellipse cx="18" cy="-67" rx="34" ry="7" />
          <ellipse cx="0" cy="-71" rx="46" ry="7" />
        </g>
        <g transform="translate(1010 176) scale(0.9)">
          <path d={tree} />
          <ellipse cx="-14" cy="-64" rx="40" ry="8" />
          <ellipse cx="18" cy="-67" rx="34" ry="7" />
          <ellipse cx="0" cy="-71" rx="46" ry="7" />
        </g>
        <g transform="translate(640 172) scale(0.55)">
          <path d={tree} />
          <ellipse cx="-14" cy="-64" rx="40" ry="8" />
          <ellipse cx="0" cy="-71" rx="46" ry="7" />
        </g>
      </g>
    </svg>
  );
}

/** A gold circle with three sound bars. */
function Logo() {
  return (
    <svg aria-hidden width="30" height="30" viewBox="0 0 30 30">
      <circle cx="15" cy="15" r="15" fill="#E2A43A" />
      <path d="M10 12v6M15 8v14M20 12v6" stroke="#24130C" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
