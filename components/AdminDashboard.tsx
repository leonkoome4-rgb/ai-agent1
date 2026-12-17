"use client";

import { useCallback, useEffect, useState } from "react";
import { TOOL_META } from "@/lib/actions";

interface Stats {
  source: "vapi" | "sema";
  persistent: boolean;
  totals: {
    calls: number;
    phoneCalls: number;
    webCalls: number;
    whatsappMessages: number;
    avgSeconds: number;
    totalMinutes: number;
  };
  byDay: Record<string, number>;
  tools: Record<string, number>;
  recentCalls: {
    id: string;
    at: string;
    seconds: number;
    channel: string;
    caller: string;
    firstQuestion: string;
    summary: string;
    tools: string[];
  }[];
  claims: { at?: string; claim?: string; verdict?: string; confidence?: number; channel?: string }[];
  setup: Record<string, boolean>;
}

const PASS_KEY = "sema.admin.pass";

const SETUP_LABELS: Record<string, string> = {
  voice: "Voice call (Vapi)",
  vapiList: "Call history (VAPI_PRIVATE_KEY)",
  search: "Web search (Tavily)",
  rumourCheck: "Rumour check (Gemini + Tavily)",
  storage: "Saved data (Upstash Redis)",
  reminders: "SMS/WhatsApp reminders (QStash)",
  email: "Email (Gmail)",
  whatsapp: "WhatsApp chat",
  sms: "Real SMS (paid)",
  phoneNumber: "Phone number (paid)",
};

const TOOL_NAMES: Record<string, string> = {
  wa_search: "WhatsApp · web search",
  wa_check_claim: "WhatsApp · rumour check",
  wa_remember: "WhatsApp · remembered",
  wa_reminder: "WhatsApp · reminder",
  reminder_delivered: "Reminders delivered",
};

const VERDICT_STYLE: Record<string, string> = {
  TRUE: "bg-green-100 text-green-900",
  FALSE: "bg-red-100 text-red-900",
  UNPROVEN: "bg-amber-100 text-amber-900",
  SCAM: "bg-red-700 text-white",
};

export default function AdminDashboard() {
  const [password, setPassword] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (pass: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/stats", { headers: { "x-admin-password": pass }, cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not load");
        setStats(null);
        sessionStorage.removeItem(PASS_KEY);
        return;
      }
      sessionStorage.setItem(PASS_KEY, pass);
      setStats(data);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(PASS_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- auto-login from this tab's session
    if (saved) load(saved);
  }, [load]);

  if (!stats) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(password);
          }}
          className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6"
        >
          <h1 className="font-marker text-3xl text-clay-ink">Sema dashboard</h1>
          <label htmlFor="pass" className="mt-6 block font-bold">
            Password
          </label>
          <input
            id="pass"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 min-h-12 w-full rounded-lg border border-line bg-white px-3 text-lg"
          />
          {error && (
            <p role="alert" className="mt-3 text-red-800">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading || !password}
            className="mt-4 min-h-12 w-full rounded-lg bg-clay text-lg font-bold text-white disabled:bg-muted"
          >
            {loading ? "Loading…" : "Open"}
          </button>
        </form>
      </main>
    );
  }

  const days = Object.entries(stats.byDay);
  const maxDay = Math.max(1, ...days.map(([, n]) => n));
  const tools = Object.entries(stats.tools).sort((a, b) => b[1] - a[1]);
  const maxTool = Math.max(1, ...tools.map(([, n]) => n));

  return (
    <main className="min-h-screen bg-paper">
      <header className="on-dark bg-earth text-sand">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <p className="font-marker text-2xl">Sema dashboard</p>
          <button
            type="button"
            onClick={() => load(sessionStorage.getItem(PASS_KEY) ?? "")}
            className="min-h-11 rounded-full bg-gold px-5 font-bold text-earth"
          >
            {loading ? "…" : "Refresh"}
          </button>
        </div>
        <div aria-hidden className="kitenge h-3" />
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8">
        {!stats.persistent && stats.source === "sema" && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
            Data resets when the server sleeps. Add Upstash Redis (free) or VAPI_PRIVATE_KEY to keep full history.
          </p>
        )}

        <section aria-label="Totals" className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="Calls" value={stats.totals.calls} sub={stats.source === "vapi" ? "last 100" : undefined} />
          <Stat label="Web calls" value={stats.totals.webCalls} />
          <Stat label="Phone calls" value={stats.totals.phoneCalls} />
          <Stat label="WhatsApp messages" value={stats.totals.whatsappMessages} />
          <Stat label="Avg call" value={`${Math.floor(stats.totals.avgSeconds / 60)}:${String(stats.totals.avgSeconds % 60).padStart(2, "0")}`} />
          <Stat label="Minutes talked" value={stats.totals.totalMinutes} />
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Calls per day (14 days)">
            <div className="flex h-40 items-end gap-1.5">
              {days.map(([day, n]) => (
                <div key={day} className="flex flex-1 flex-col items-center gap-1" title={`${day}: ${n}`}>
                  <span className="text-xs text-muted">{n || ""}</span>
                  <div className="w-full rounded-t bg-clay" style={{ height: `${(n / maxDay) * 120}px`, minHeight: n ? 4 : 1 }} />
                  <span className="text-[10px] text-muted">{day.slice(8)}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card title="What Sema did">
            {tools.length === 0 ? (
              <p className="text-muted">No tool use yet.</p>
            ) : (
              <ul className="grid gap-2">
                {tools.map(([name, n]) => (
                  <li key={name} className="grid grid-cols-[10rem_1fr_2.5rem] items-center gap-3">
                    <span className="truncate text-sm">{TOOL_META[name]?.en ?? TOOL_NAMES[name] ?? name}</span>
                    <span className="h-3 rounded bg-gold" style={{ width: `${(n / maxTool) * 100}%` }} />
                    <span className="text-right text-sm font-bold">{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card title="Recent calls">
          {stats.recentCalls.length === 0 ? (
            <p className="text-muted">No calls yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted">
                  <tr>
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">How</th>
                    <th className="py-2 pr-3">Length</th>
                    <th className="py-2 pr-3">First question / summary</th>
                    <th className="py-2">Tools</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {stats.recentCalls.map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="whitespace-nowrap py-2 pr-3">{c.at ? new Date(c.at).toLocaleString() : "—"}</td>
                      <td className="py-2 pr-3">{c.channel === "phone" ? `📞 ${c.caller}` : "🌐 web"}</td>
                      <td className="py-2 pr-3">{c.seconds ? `${Math.floor(c.seconds / 60)}m ${c.seconds % 60}s` : "—"}</td>
                      <td className="py-2 pr-3">
                        {c.firstQuestion && <p>“{c.firstQuestion}”</p>}
                        {c.summary && <p className="text-muted">{c.summary}</p>}
                      </td>
                      <td className="py-2 text-muted">{[...new Set(c.tools)].join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Latest rumour checks">
            {stats.claims.length === 0 ? (
              <p className="text-muted">None yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {stats.claims.map((c, i) => (
                  <li key={i} className="flex items-start gap-3 py-2">
                    <span className={`rounded px-2 py-0.5 text-xs font-bold ${VERDICT_STYLE[c.verdict ?? ""] ?? "bg-paper"}`}>
                      {c.verdict}
                    </span>
                    <span className="flex-1 text-sm">{c.claim}</span>
                    <span className="text-xs text-muted">{c.channel === "whatsapp" ? "WhatsApp" : "voice"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Setup checklist">
            <ul className="grid gap-1.5">
              {Object.entries(SETUP_LABELS).map(([key, label]) => (
                <li key={key} className="flex items-center gap-2 text-sm">
                  <span aria-hidden>{stats.setup[key] ? "✅" : "⬜"}</span>
                  <span className={stats.setup[key] ? "" : "text-muted"}>{label}</span>
                  <span className="sr-only">{stats.setup[key] ? "on" : "off"}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </main>
  );
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-marker text-3xl text-clay-ink">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <h2 className="mb-4 font-bold">{title}</h2>
      {children}
    </section>
  );
}
