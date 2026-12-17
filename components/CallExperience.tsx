"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type Vapi from "@vapi-ai/web";
import { actionsFromMessage, mergeActions, type ActionItem } from "@/lib/actions";
import type { Lang, Strings } from "@/lib/i18n";
import Transcript, { type Line } from "./Transcript";
import ActionsPanel from "./ActionsPanel";
import MicHelp from "./MicHelp";
import {
  addFact,
  addReminder,
  forgetAll,
  getFacts,
  getReminders,
  removeReminder,
  type WebReminder,
} from "@/lib/browserMemory";

// Real questions people ask, in the languages they use.
const EXAMPLES = [
  "Ng'ombe wangu ana homa, nifanye nini?",
  "Is it true that hot lemon water cures malaria?",
  "Nikumbushe kunywa dawa baada ya saa moja.",
  "Majani ya mahindi yanageuka manjano. Kwa nini?",
  "How do I cook pilau?",
];

type Status = "idle" | "connecting" | "active" | "ended";
type Problem = null | "mic-blocked" | "no-mic" | "failed";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;

export default function CallExperience({
  t,
  lang,
  phone,
  assistantId,
}: {
  t: Strings;
  lang: Lang;
  phone?: string;
  assistantId?: string;
}) {
  const vapiRef = useRef<Vapi | null>(null);
  const talkRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [speaking, setSpeaking] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState<Line | null>(null);
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [problem, setProblem] = useState<Problem>(null);
  const [facts, setFacts] = useState<string[]>([]);
  const [reminders, setReminders] = useState<WebReminder[]>([]);
  const [dueReminder, setDueReminder] = useState<WebReminder | null>(null);
  const handled = useRef(new Set<string>());

  // Load what this browser remembers.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading localStorage after mount
    setFacts(getFacts());
    setReminders(getReminders());
  }, []);

  // Fire web reminders while the page is open.
  useEffect(() => {
    const timers = reminders.map((r) =>
      window.setTimeout(() => {
        removeReminder(r.id);
        setReminders(getReminders());
        setDueReminder(r);
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("⏰ Sema", { body: r.message });
          }
        } catch {
          // Some phones only allow notifications from a service worker. The banner still shows.
        }
      }, Math.max(0, Date.parse(r.dueAt) - Date.now()))
    );
    return () => timers.forEach(clearTimeout);
  }, [reminders]);

  const forget = useCallback(() => {
    forgetAll();
    setFacts([]);
    setReminders([]);
  }, []);

  const configured = Boolean(PUBLIC_KEY && assistantId);
  const inCall = status === "connecting" || status === "active";

  // Create the Vapi client once, in the browser only.
  useEffect(() => {
    if (!PUBLIC_KEY) return;
    let cancelled = false;
    let vapi: Vapi | null = null;

    // Save new memories and web reminders as Sema creates them.
    const saveFinished = (updates: Partial<ActionItem>[]) => {
      for (const a of updates) {
        if (a.status !== "done" || !a.id || !a.result || handled.current.has(a.id)) continue;
        handled.current.add(a.id);
        if (a.name === "remember_caller" && a.result.summary) {
          setFacts(addFact(a.result.summary));
        }
        if (a.name === "set_reminder" && !a.result.to && a.result.dueAt) {
          addReminder({ id: a.id, message: String(a.result.message ?? ""), dueAt: a.result.dueAt });
          setReminders(getReminders());
          if (typeof Notification !== "undefined" && Notification.permission === "default") {
            Notification.requestPermission().catch(() => {});
          }
        }
      }
    };

    import("@vapi-ai/web").then(({ default: VapiClass }) => {
      if (cancelled) return;
      vapi = new VapiClass(PUBLIC_KEY);
      vapiRef.current = vapi;

      vapi.on("call-start", () => setStatus("active"));
      vapi.on("call-end", () => {
        setStatus("ended");
        setSpeaking(false);
        setPartial(null);
      });
      vapi.on("speech-start", () => setSpeaking(true));
      vapi.on("speech-end", () => setSpeaking(false));
      vapi.on("error", (e: unknown) => {
        console.error("Vapi error", e);
        setProblem(isPermissionError(e) ? "mic-blocked" : "failed");
        setStatus("idle");
        setSpeaking(false);
      });
      vapi.on("message", (msg: { type?: string; [k: string]: unknown }) => {
        if (msg.type === "transcript") {
          const line: Line = {
            role: msg.role === "assistant" ? "assistant" : "user",
            text: String(msg.transcript ?? ""),
          };
          if (msg.transcriptType === "final") {
            setPartial(null);
            setLines((prev) => appendLine(prev, line));
          } else {
            setPartial(line);
          }
          return;
        }
        const updates = actionsFromMessage(msg);
        if (updates.length) {
          setActions((prev) => mergeActions(prev, updates));
          saveFinished(updates);
        }
      });
    });

    return () => {
      cancelled = true;
      vapi?.removeAllListeners();
      vapi?.stop();
      vapiRef.current = null;
    };
  }, []);

  // Keep keyboard focus on the button that is on screen.
  useEffect(() => {
    if (inCall) endRef.current?.focus();
    else if (status === "ended") talkRef.current?.focus();
  }, [inCall, status]);

  const startCall = useCallback(async () => {
    const vapi = vapiRef.current;
    if (!vapi || !assistantId) return;
    setProblem(null);

    // Ask for the mic ourselves first, so we can explain clearly if it is blocked.
    const mic = await checkMicrophone();
    if (mic !== "ok") {
      setProblem(mic);
      return;
    }

    setLines([]);
    setPartial(null);
    setActions([]);
    setStatus("connecting");
    try {
      const call = await vapi.start(assistantId, { variableValues: { memory: getFacts().join("; ") } });
      if (!call) setStatus("idle");
    } catch (e) {
      setProblem(isPermissionError(e) ? "mic-blocked" : "failed");
      setStatus("idle");
    }
  }, [assistantId]);

  const endCall = useCallback(() => {
    vapiRef.current?.stop();
    setStatus("ended");
    setSpeaking(false);
  }, []);

  const stateLabel =
    status === "connecting"
      ? t.connecting
      : status === "active"
        ? speaking
          ? t.speaking
          : t.listening
        : status === "ended"
          ? t.ended
          : "";

  const showConversation = inCall || lines.length > 0;
  const dot =
    status === "active" ? (speaking ? "bg-clay" : "bg-gold") : status === "connecting" ? "bg-amber-500" : "bg-muted";

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:gap-x-16">
      {/* What Sema is, and the call itself. */}
      <div>
        <section
          id="call"
          tabIndex={-1}
          aria-label={t.talk}
          className="flex flex-col items-center gap-5 outline-none sm:items-start"
        >
          <div className="relative flex h-48 w-48 items-center justify-center">
            {!inCall && <KitengeRing />}
            {status === "active" && !speaking && (
              <span aria-hidden className="sema-ring absolute inset-0 rounded-full bg-gold" />
            )}
            {status === "connecting" && (
              <span
                aria-hidden
                className="sema-spin absolute -inset-2 rounded-full border-4 border-line border-t-clay"
              />
            )}

            {inCall ? (
              <div
                aria-hidden
                className="relative flex h-full w-full items-center justify-center rounded-full bg-clay text-white"
              >
                {speaking ? <SpeakingBars /> : <MicIcon size={64} />}
              </div>
            ) : (
              <button
                ref={talkRef}
                type="button"
                onClick={startCall}
                disabled={!configured}
                aria-label={t.talkAria}
                className="pop relative flex h-full w-full flex-col items-center justify-center gap-2 rounded-full bg-clay px-6 text-white shadow-[0_14px_30px_-12px_rgba(194,80,42,0.7)] transition hover:bg-clay-dark active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-muted"
              >
                <MicIcon size={56} />
                <span className="text-xl font-bold leading-tight">{status === "ended" ? t.talkAgain : t.talk}</span>
              </button>
            )}
          </div>

          {/* Spoken out by screen readers when it changes. */}
          <p role="status" aria-live="polite" className="flex items-center gap-2 text-xl font-bold empty:-mt-5">
            {stateLabel && (
              <>
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                {stateLabel}
              </>
            )}
          </p>

          {inCall && (
            <button
              ref={endRef}
              type="button"
              onClick={endCall}
              aria-label={t.endAria}
              className="flex min-h-14 items-center justify-center gap-3 rounded-xl bg-red-700 px-8 text-xl font-bold text-white transition hover:bg-red-800 active:scale-[0.98]"
            >
              <HangUpIcon />
              {t.end}
            </button>
          )}

          {dueReminder && (
            <div role="alert" className="flex max-w-md items-start gap-3 rounded-lg border border-gold bg-gold-light px-4 py-3 text-lg">
              <span aria-hidden>⏰</span>
              <p className="flex-1">
                <strong>{t.reminderDue}</strong> {dueReminder.message}
              </p>
              <button type="button" onClick={() => setDueReminder(null)} className="min-h-11 font-bold underline">
                {t.close}
              </button>
            </div>
          )}

          {!configured && <Notice tone="amber">{t.notSetup}</Notice>}
          {problem === "mic-blocked" && <MicHelp t={t} onRetry={startCall} onClose={() => setProblem(null)} />}
          {problem === "no-mic" && <Notice tone="red">{t.noMic}</Notice>}
          {problem === "failed" && <Notice tone="red">{t.callFailed}</Notice>}

          {(facts.length > 0 || reminders.length > 0) && (
            <MemoryBox t={t} facts={facts} reminders={reminders} onForget={forget} />
          )}

          {phone && (
            <p className="text-lg text-muted">
              {t.orCall}{" "}
              <a
                href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                className="whitespace-nowrap font-bold text-clay-ink underline underline-offset-4"
              >
                {phone}
              </a>
              <span className="block text-base">{t.anyPhone}</span>
            </p>
          )}
        </section>
      </div>

      {/* The conversation: right column on desktop, under the button on phones. Before a call it suggests questions. */}
      <div className="flex flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {showConversation ? (
          <Transcript t={t} lines={lines} partial={partial} />
        ) : (
          <section aria-labelledby="try-title" className="rounded-xl border border-line bg-surface">
            <h2 id="try-title" className="border-b border-line px-5 py-3 font-hand text-3xl text-clay-ink">
              {t.tryAsking}
            </h2>
            <ul className="divide-y divide-line">
              {EXAMPLES.map((q) => (
                <li key={q} className="px-5 py-4 text-lg">
                  {q}
                </li>
              ))}
            </ul>
          </section>
        )}
        {(inCall || actions.length > 0) && <ActionsPanel t={t} lang={lang} actions={actions} />}
      </div>

      <section aria-labelledby="features-title" className="border-t border-line pt-8 lg:col-start-1 lg:row-start-2">
          <h2 id="features-title" className="text-lg font-bold">
            {t.featuresLabel}
          </h2>
          <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {t.features.map((f) => (
              <div key={f.title}>
                <dt className="flex items-center gap-2 font-bold">
                  <span aria-hidden className="h-2.5 w-2.5 rotate-45 bg-gold" />
                  {f.title}
                </dt>
                <dd className="mt-1 text-muted">{f.text}</dd>
              </div>
            ))}
          </dl>
      </section>
    </div>
  );
}

/** What Sema remembers in this browser, and upcoming reminders. The caller can wipe it all. */
function MemoryBox({
  t,
  facts,
  reminders,
  onForget,
}: {
  t: Strings;
  facts: string[];
  reminders: WebReminder[];
  onForget: () => void;
}) {
  return (
    <section aria-labelledby="memory-title" className="w-full max-w-md rounded-xl border border-line bg-surface px-5 py-4">
      <h2 id="memory-title" className="flex items-center gap-2 font-bold">
        <span aria-hidden>🧠</span>
        {t.memoryTitle}
      </h2>
      {facts.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-base text-muted">
          {facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {reminders.length > 0 && (
        <>
          <h3 className="mt-3 font-bold">⏰ {t.remindersTitle}</h3>
          <ul className="mt-1 text-base text-muted">
            {reminders.map((r) => (
              <li key={r.id}>
                {new Date(r.dueAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} — {r.message}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-muted">{t.keepOpen}</p>
        </>
      )}
      <p className="mt-2 text-sm text-muted">{t.memoryNote}</p>
      <button type="button" onClick={onForget} className="mt-2 min-h-11 text-base font-bold text-clay-ink underline underline-offset-4">
        {t.forget}
      </button>
    </section>
  );
}

/** Diamonds and dots, like kitenge cloth, in a slowly turning ring. */
function KitengeRing() {
  return (
    <svg aria-hidden className="spin-slow absolute -inset-5" viewBox="0 0 232 232">
      <circle cx="116" cy="116" r="110" fill="none" stroke="#E2A43A" strokeWidth="3" strokeDasharray="1 13" strokeLinecap="round" />
      <circle cx="116" cy="116" r="103" fill="none" stroke="#C2502A" strokeWidth="6" strokeDasharray="6 8" />
    </svg>
  );
}

function Notice({ tone, children }: { tone: "amber" | "red"; children: React.ReactNode }) {
  const style = tone === "amber" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-red-300 bg-red-50 text-red-900";
  return (
    <p role={tone === "red" ? "alert" : "status"} className={`max-w-md rounded-lg border px-4 py-3 text-lg ${style}`}>
      {children}
    </p>
  );
}

/** Join back-to-back finals from the same speaker into one bubble. */
function appendLine(prev: Line[], line: Line): Line[] {
  if (!line.text.trim()) return prev;
  const last = prev[prev.length - 1];
  if (last && last.role === line.role) {
    return [...prev.slice(0, -1), { ...last, text: `${last.text} ${line.text}` }];
  }
  return [...prev, line];
}

async function checkMicrophone(): Promise<"ok" | "mic-blocked" | "no-mic"> {
  if (!navigator.mediaDevices?.getUserMedia) return "no-mic";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return "ok";
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === "NotFoundError" || name === "OverconstrainedError") return "no-mic";
    return "mic-blocked";
  }
}

function isPermissionError(e: unknown): boolean {
  const text = JSON.stringify(e ?? "").toLowerCase();
  return text.includes("permission") || text.includes("notallowed");
}

function MicIcon({ size }: { size: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11z" />
    </svg>
  );
}

function HangUpIcon() {
  return (
    <svg aria-hidden width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1a1 1 0 0 1-.56.9 11.5 11.5 0 0 0-2.66 1.85 1 1 0 0 1-1.4 0L.29 13.08a1 1 0 0 1 0-1.41C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67a1 1 0 0 1 0 1.41l-2.48 2.49a1 1 0 0 1-1.4 0 11.3 11.3 0 0 0-2.67-1.85 1 1 0 0 1-.56-.9v-3.1A15 15 0 0 0 12 9z" />
    </svg>
  );
}

function SpeakingBars() {
  return (
    <span aria-hidden className="flex h-20 items-end gap-2">
      {[0, 0.2, 0.4, 0.1, 0.3].map((d, i) => (
        <span key={i} className="sema-bar block h-20 w-3 rounded-full bg-white" style={{ animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}
