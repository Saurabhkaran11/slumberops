"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CheckResult,
  FileDiff,
  IntegrationStatus,
  PipelineEvent,
  PipelineState,
  ShipResult,
  VerificationReport,
} from "@/lib/types";

type PresetSummary = {
  id: string;
  title: string;
  emoji: string;
  tagline: string;
  category: string;
  priority: string;
  backlogItems: string[];
};

type RunStatus = "idle" | "running" | "done" | "failed";

const STAGES: Array<{ key: string; label: string; sub: string; states: PipelineState[] }> = [
  { key: "QUEUED", label: "Queued", sub: "Backlog received", states: ["QUEUED"] },
  { key: "TRIAGED", label: "Triaged", sub: "eve agent + Vercel Board", states: ["TRIAGED"] },
  { key: "DROID_WORKING", label: "Droids working", sub: "Factory Workstream", states: ["DROID_WORKING"] },
  { key: "VERIFIED", label: "Verified", sub: "Vercel Sandbox", states: ["SANDBOX_VERIFIED", "FALLBACK_VERIFIED"] },
  { key: "SHIPPED", label: "Shipped", sub: "Vercel preview", states: ["SHIPPED"] },
];

const SERVICE_LABEL: Record<string, string> = {
  eve: "eve",
  board: "Board",
  "factory-droid": "Droid",
  "vercel-sandbox": "Sandbox",
  "vercel-deploy": "Deploy",
  slumberops: "SlumberOps",
};

function stageIndex(state: PipelineState | null): number {
  if (!state) return -1;
  return STAGES.findIndex((s) => s.states.includes(state));
}

function fmt(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function Home() {
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [health, setHealth] = useState<IntegrationStatus | null>(null);
  const [fastForward, setFastForward] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");
  const [tasks, setTasks] = useState("");
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [status, setStatus] = useState<RunStatus>("idle");
  const [activeLabel, setActiveLabel] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [boardFeed, setBoardFeed] = useState<BoardFeed | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { status: IntegrationStatus; presets: PresetSummary[] }) => {
        setHealth(d.status);
        setPresets(d.presets);
      })
      .catch(() => setError("Could not reach /api/health"));
  }, []);

  const refreshBoard = useCallback(() => {
    fetch("/api/backlog", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: BoardFeed) => setBoardFeed(d))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshBoard();
  }, [refreshBoard]);

  useEffect(() => {
    if (status === "done" || status === "failed") refreshBoard();
  }, [status, refreshBoard]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [events.length]);

  const ingest = useCallback((e: PipelineEvent) => {
    setEvents((prev) => (prev.some((p) => p.seq === e.seq) ? prev : [...prev, e].sort((a, b) => a.seq - b.seq)));
    if (e.type === "run.completed") setStatus("done");
    if (e.type === "run.failed") setStatus("failed");
  }, []);

  /** Polling fallback if the stream drops mid-run (1s cadence). */
  const poll = useCallback(
    async (runId: string, after: number) => {
      let cursor = after;
      for (let i = 0; i < 120; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const res = await fetch(`/api/sleigh?runId=${encodeURIComponent(runId)}&after=${cursor}`, { cache: "no-store" });
        if (!res.ok) break;
        const { events: batch } = (await res.json()) as { events: PipelineEvent[] };
        for (const e of batch) {
          ingest(e);
          cursor = Math.max(cursor, e.seq);
          if (e.type === "run.completed" || e.type === "run.failed") return true;
        }
      }
      return false;
    },
    [ingest],
  );

  const start = useCallback(
    async (payload: { presetId?: string; repoUrl?: string; tasks?: string }, label: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setEvents([]);
      setError(null);
      setStatus("running");
      setActiveLabel(label);
      let runId: string | null = null;
      let lastSeq = -1;
      let finished = false;
      try {
        const res = await fetch("/api/sleigh", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...payload, fastForward }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buffer.indexOf("\n\n")) >= 0) {
            const frame = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const data = frame
              .split("\n")
              .filter((l) => l.startsWith("data: "))
              .map((l) => l.slice(6))
              .join("\n");
            if (!data) continue;
            const e = JSON.parse(data) as PipelineEvent;
            runId = e.runId;
            lastSeq = e.seq;
            ingest(e);
            if (e.type === "run.completed" || e.type === "run.failed") finished = true;
          }
        }
        if (!finished && runId) finished = await poll(runId, lastSeq);
        if (!finished) throw new Error("Stream ended before the run finished");
      } catch (err) {
        if (controller.signal.aborted) return;
        if (runId && !finished && (await poll(runId, lastSeq).catch(() => false))) return;
        setStatus("failed");
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [fastForward, ingest, poll],
  );

  const view = useMemo(() => {
    const stateEvents = events.filter((e) => e.type === "state.changed" && e.state);
    const current = stateEvents.at(-1)?.state ?? null;
    const reachedAt: Record<number, number> = {};
    for (const e of stateEvents) {
      const i = stageIndex(e.state!);
      if (i >= 0 && reachedAt[i] === undefined) reachedAt[i] = e.t;
    }
    const lastReached = Math.max(-1, ...stateEvents.map((e) => stageIndex(e.state!)));
    const verifications = events.filter((e) => e.type === "verification.result").map((e) => e.data as VerificationReport);
    const before = verifications.find((v) => v.phase === "before");
    const after = [...verifications].reverse().find((v) => v.phase === "after");
    const diffs = (events.find((e) => e.type === "diff")?.data as FileDiff[] | undefined) ?? [];
    const ship = events.find((e) => e.type === "shipped")?.data as (ShipResult & { mode: string; detail: string }) | undefined;
    const triage = events.find((e) => e.type === "triage.result");
    const completed = events.find((e) => e.type === "run.completed" || e.type === "run.failed");
    const verifiedState = stateEvents.find((e) => e.state === "SANDBOX_VERIFIED" || e.state === "FALLBACK_VERIFIED")?.state;
    return { current, reachedAt, lastReached, before, after, diffs, ship, triage, completed, verifiedState, failed: current === "FAILED" };
  }, [events]);

  const patchText = useMemo(() => view.diffs.map((d) => d.diff).join("\n\n"), [view.diffs]);
  const previewable = view.ship && view.ship.kind !== "patch-bundle";

  return (
    <main className="stars mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-night-800 text-2xl ring-1 ring-white/10">
              🌙
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">SlumberOps</h1>
          </div>
          <p className="mt-2 max-w-xl text-sm text-slate-300 sm:text-base">
            Your backlog runs overnight. You sleep. eve triages, Vercel Board queues, Factory Droids patch, Vercel Sandbox
            verifies, Vercel ships the preview.
          </p>
        </div>
        <ModeToggle fastForward={fastForward} onChange={setFastForward} disabled={status === "running"} />
      </header>

      <IntegrationChips health={health} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* Left column: inputs + live stream */}
        <section className="flex min-w-0 flex-col gap-6">
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">1-tap live presets · no sign-in</h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {(presets.length ? presets : SKELETON).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={!presets.length || status === "running"}
                  onClick={() => start({ presetId: p.id }, `${p.emoji} ${p.title}`)}
                  className="group flex min-h-[112px] flex-col rounded-2xl bg-night-900/80 p-4 text-left ring-1 ring-white/10 transition hover:bg-night-800 hover:ring-moon/50 focus-visible:outline-2 focus-visible:outline-moon disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="flex items-center justify-between">
                    <span className="text-2xl" aria-hidden>
                      {p.emoji}
                    </span>
                    <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300">{p.priority}</span>
                  </span>
                  <span className="mt-2 font-medium text-white">{p.title}</span>
                  <span className="mt-1 text-xs text-slate-400">{p.tagline}</span>
                </button>
              ))}
            </div>
          </div>

          <form
            className="rounded-2xl bg-night-900/80 p-4 ring-1 ring-white/10"
            onSubmit={(e) => {
              e.preventDefault();
              start({ repoUrl: repoUrl.trim() || undefined, tasks: tasks.trim() || undefined }, repoUrl.trim() ? repoUrl.trim() : "Custom backlog");
            }}
          >
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Custom repo / backlog</h2>
            <label className="mt-3 block text-xs text-slate-400" htmlFor="repo">
              Public GitHub repo (optional)
            </label>
            <input
              id="repo"
              inputMode="url"
              autoComplete="off"
              placeholder="https://github.com/owner/repo"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              className="mt-1 w-full rounded-xl bg-night-950 px-3 py-2.5 text-sm text-white ring-1 ring-white/10 placeholder:text-slate-500 focus:outline-none focus:ring-moon/60"
            />
            <label className="mt-3 block text-xs text-slate-400" htmlFor="tasks">
              Backlog tasks in plain English, one per line
            </label>
            <textarea
              id="tasks"
              rows={3}
              placeholder={"Checkout page crashes when the payments API returns 503\nIcon buttons have no aria-label"}
              value={tasks}
              onChange={(e) => setTasks(e.target.value)}
              className="mt-1 w-full resize-y rounded-xl bg-night-950 px-3 py-2.5 text-sm text-white ring-1 ring-white/10 placeholder:text-slate-500 focus:outline-none focus:ring-moon/60"
            />
            <button
              type="submit"
              disabled={status === "running" || (!repoUrl.trim() && !tasks.trim())}
              className="mt-3 w-full rounded-xl bg-moon px-4 py-2.5 text-sm font-semibold text-night-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              Enqueue on Board & run
            </button>
          </form>

          {status !== "idle" && (
            <div className="rounded-2xl bg-night-900/80 p-4 ring-1 ring-white/10">
              <div className="flex items-center justify-between gap-3">
                <h2 className="truncate text-sm font-medium text-white">{activeLabel}</h2>
                <RunBadge status={status} t={events.at(-1)?.t ?? 0} />
              </div>
              <Timeline view={view} />
              <div
                ref={logRef}
                className="mt-4 max-h-72 overflow-y-auto rounded-xl bg-night-950 p-3 font-mono text-[11px] leading-relaxed text-slate-300 ring-1 ring-white/5"
                aria-live="polite"
              >
                {events.map((e) => (
                  <div key={e.seq} className="flex gap-2">
                    <span className="shrink-0 text-slate-500">{fmt(e.t).padStart(5, " ")}</span>
                    {e.service && <span className="shrink-0 text-indigo-300">[{SERVICE_LABEL[e.service] ?? e.service}]</span>}
                    {e.mode && (
                      <span className={`shrink-0 ${e.mode === "live" ? "text-emerald-300" : "text-amber-300"}`}>{e.mode === "live" ? "live" : "fallback"}</span>
                    )}
                    <span className={e.type === "run.failed" ? "text-rose-300" : e.type === "run.completed" ? "text-emerald-200" : ""}>{e.message}</span>
                  </div>
                ))}
                {status === "running" && <div className="animate-pulse text-slate-500">▍</div>}
              </div>
            </div>
          )}
          {error && <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200 ring-1 ring-rose-400/30">{error}</p>}
        </section>

        {/* Right column: results + preview */}
        <section className="flex min-w-0 flex-col gap-6">
          {status === "idle" ? (
            <EmptyState />
          ) : (
            <>
              {view.triage && <TriageCard event={view.triage} />}
              {(view.before || view.after) && <VerifyCard before={view.before} after={view.after} verifiedState={view.verifiedState} />}
              {view.diffs.length > 0 && <DiffCard diffs={view.diffs} patchText={patchText} />}
              {view.ship && (
                <div className="rounded-2xl bg-night-900/80 p-4 ring-1 ring-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-medium text-white">🚀 Shipped</h3>
                      <p className="text-xs text-slate-400">{view.ship.detail}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {previewable && view.ship.kind === "slumberops-preview" && (
                        <a
                          href={`${view.ship.previewUrl}?v=before`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl bg-white/5 px-3 py-2 text-xs text-slate-200 ring-1 ring-white/10 hover:bg-white/10"
                        >
                          Before
                        </a>
                      )}
                      <a
                        href={view.ship.previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-moon px-3 py-2 text-xs font-semibold text-night-950 hover:brightness-110"
                      >
                        {view.ship.kind === "patch-bundle" ? "Open repo" : "Open preview ↗"}
                      </a>
                    </div>
                  </div>
                  {previewable && (
                    <iframe
                      title="Shipped preview"
                      src={view.ship.previewUrl}
                      className="mt-4 hidden h-[420px] w-full rounded-xl bg-white ring-1 ring-white/10 lg:block"
                    />
                  )}
                </div>
              )}
            </>
          )}
          <BoardPanel feed={boardFeed} />
        </section>
      </div>

      <footer className="mt-14 flex flex-col items-center gap-1 text-center text-xs text-slate-500">
        <p>Built for Sleigh the Backlog · Vercel × Factory × Orion</p>
        <p>Don&apos;t bring your backlog home for the holidays. Sleep soundly. 🌙</p>
      </footer>
    </main>
  );
}

type BoardFeed = {
  mode: "vercel" | "local-memory";
  channel: string;
  error?: string;
  tasks: Array<{ id: string; text: string; labels: Record<string, string>; state: string; replies: number; last: string }>;
};

function BoardPanel({ feed }: { feed: BoardFeed | null }) {
  if (!feed) return null;
  const tone = (state: string) =>
    state === "completed" ? "text-emerald-300" : state === "failed" || state === "canceled" ? "text-rose-300" : "text-amber-200";
  return (
    <div className="rounded-2xl bg-night-900/60 p-4 ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-white">📋 Vercel Board · #{feed.channel}</h3>
        <span className="font-mono text-[10px] text-slate-500">{feed.mode === "vercel" ? "team board" : "in-process board"}</span>
      </div>
      {feed.tasks.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">{feed.error ? `Board unavailable: ${feed.error}` : "No tasks yet. Run a preset to enqueue one."}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {feed.tasks.map((t) => (
            <li key={t.id} className="rounded-xl bg-night-950 px-3 py-2 ring-1 ring-white/5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-slate-200">
                  <span className="font-mono text-slate-500">#{t.id}</span> {t.text}
                </span>
                <span className={`shrink-0 font-mono text-[10px] ${tone(t.state)}`}>{t.state}</span>
              </div>
              {t.last && <p className="mt-1 truncate font-mono text-[10px] text-slate-500">↳ {t.last}</p>}
              <p className="mt-0.5 text-[10px] text-slate-600">{t.replies} threaded updates{t.labels.priority ? ` · ${t.labels.priority}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SKELETON: PresetSummary[] = [1, 2, 3].map((i) => ({
  id: `s${i}`,
  title: "Loading…",
  emoji: "⏳",
  tagline: "",
  category: "",
  priority: "··",
  backlogItems: [],
}));

function ModeToggle({ fastForward, onChange, disabled }: { fastForward: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  return (
    <div role="radiogroup" aria-label="Run mode" className="inline-flex rounded-xl bg-night-900 p-1 ring-1 ring-white/10">
      {[
        { v: false, label: "Live stream", hint: "real sponsor services" },
        { v: true, label: "Fast-forward", hint: "local, no pacing" },
      ].map((o) => (
        <button
          key={o.label}
          type="button"
          role="radio"
          aria-checked={fastForward === o.v}
          disabled={disabled}
          onClick={() => onChange(o.v)}
          className={`rounded-lg px-3 py-1.5 text-left text-xs transition disabled:opacity-60 ${
            fastForward === o.v ? "bg-night-700 text-white" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <span className="block font-medium">{o.label}</span>
          <span className="block text-[10px] opacity-70">{o.hint}</span>
        </button>
      ))}
    </div>
  );
}

function IntegrationChips({ health }: { health: IntegrationStatus | null }) {
  const items = health
    ? [
        { name: "eve", live: health.eve.mode === "remote", detail: health.eve.detail },
        { name: "Vercel Board", live: health.board.mode === "vercel", detail: health.board.detail },
        { name: "Factory Droid", live: health.droid.mode !== "deterministic", detail: health.droid.detail },
        { name: "Vercel Sandbox", live: health.sandbox.mode === "vercel", detail: health.sandbox.detail },
        { name: "Vercel Deploy", live: health.deploy.mode === "vercel-api", detail: health.deploy.detail },
      ]
    : [];
  return (
    <ul className="mt-5 flex flex-wrap gap-2" aria-label="Integration status">
      {items.map((i) => (
        <li key={i.name} title={i.detail} className="flex items-center gap-1.5 rounded-full bg-night-900/80 px-3 py-1 text-[11px] text-slate-300 ring-1 ring-white/10">
          <span className={`h-1.5 w-1.5 rounded-full ${i.live ? "bg-emerald-400" : "bg-amber-400"}`} aria-hidden />
          {i.name}
          <span className="text-slate-500">{i.live ? "live" : "fallback"}</span>
        </li>
      ))}
    </ul>
  );
}

function RunBadge({ status, t }: { status: RunStatus; t: number }) {
  const cls =
    status === "done"
      ? "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30"
      : status === "failed"
        ? "bg-rose-500/15 text-rose-200 ring-rose-400/30"
        : "bg-amber-500/15 text-amber-100 ring-amber-300/30";
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] ring-1 ${cls}`}>
      {status === "running" ? "running" : status} · {fmt(t)}
    </span>
  );
}

function Timeline({ view }: { view: { lastReached: number; reachedAt: Record<number, number>; failed: boolean; verifiedState?: PipelineState } }) {
  return (
    <ol className="mt-4 grid gap-3 sm:grid-cols-5 sm:gap-2">
      {STAGES.map((s, i) => {
        const done = i < view.lastReached || (i === view.lastReached && i === STAGES.length - 1);
        const active = i === view.lastReached && !done && !view.failed;
        const failedHere = view.failed && i === view.lastReached + 1;
        const sub = s.key === "VERIFIED" && view.verifiedState === "FALLBACK_VERIFIED" ? "Fallback verified" : s.sub;
        return (
          <li key={s.key} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ring-1 ${
                failedHere
                  ? "bg-rose-500/20 text-rose-200 ring-rose-400/50"
                  : done || (i <= view.lastReached && !active)
                    ? "bg-emerald-500/20 text-emerald-200 ring-emerald-400/50"
                    : active
                      ? "pulse-ring bg-moon/20 text-moon ring-moon/60"
                      : "bg-white/5 text-slate-500 ring-white/10"
              }`}
              aria-hidden
            >
              {failedHere ? "✕" : i < view.lastReached || done ? "✓" : i + 1}
            </span>
            <span className="min-w-0">
              <span className={`block text-xs font-medium ${i <= view.lastReached ? "text-white" : "text-slate-500"}`}>{s.label}</span>
              <span className="block text-[10px] text-slate-500">
                {sub}
                {view.reachedAt[i] !== undefined && ` · ${fmt(view.reachedAt[i])}`}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function EmptyState() {
  return (
    <div className="flex min-h-[320px] flex-col justify-center rounded-2xl bg-night-900/60 p-6 ring-1 ring-white/10">
      <p className="text-4xl" aria-hidden>
        🛏️
      </p>
      <h2 className="mt-3 text-lg font-medium text-white">Tap a preset. Watch the factory run.</h2>
      <ol className="mt-3 space-y-1.5 text-sm text-slate-300">
        <li>1. eve triages the backlog and files it on Vercel Board</li>
        <li>2. A Factory Workstream runs two Droids: Diagnose &amp; Patch ∥ Verify &amp; Test</li>
        <li>3. A Vercel Sandbox microVM reproduces the bugs, then proves the fix</li>
        <li>4. Vercel ships a preview URL. You go to bed.</li>
      </ol>
      <p className="mt-4 text-xs text-slate-500">Green chips = live sponsor service. Amber = real local fallback, so the demo never hangs.</p>
    </div>
  );
}

function TriageCard({ event }: { event: PipelineEvent }) {
  const d = event.data as { title: string; priority: string; category: string; confidence: number; rationale: string; items: string[]; detail: string };
  return (
    <div className="rounded-2xl bg-night-900/80 p-4 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium text-white">🧠 eve triage</h3>
        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-200">{d.priority}</span>
        <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] text-indigo-200">{d.category}</span>
        <span className="font-mono text-[10px] text-slate-500">conf {d.confidence}</span>
      </div>
      <ul className="mt-2 space-y-1 text-xs text-slate-300">
        {d.items.slice(0, 6).map((i) => (
          <li key={i}>• {i}</li>
        ))}
      </ul>
      <p className="mt-2 text-[10px] text-slate-500">{d.detail}</p>
    </div>
  );
}

function Checks({ checks, title }: { checks: CheckResult[]; title: string }) {
  return (
    <div className="min-w-0">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</h4>
      <ul className="mt-2 space-y-1.5">
        {checks.map((c) => (
          <li key={c.name} className="text-xs">
            <span className={c.pass ? "text-emerald-300" : "text-rose-300"}>{c.pass ? "✓" : "✕"}</span>{" "}
            <span className="text-slate-200">{c.name}</span>
            <span className="block break-words pl-4 text-[10px] text-slate-500">{c.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function VerifyCard({ before, after, verifiedState }: { before?: VerificationReport; after?: VerificationReport; verifiedState?: PipelineState }) {
  const runtime = (after ?? before)?.runtime === "vercel-sandbox" ? "Vercel Sandbox microVM" : "local isolated process";
  return (
    <div className="rounded-2xl bg-night-900/80 p-4 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-white">🧪 Verification</h3>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${verifiedState === "SANDBOX_VERIFIED" ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-100"}`}>
          {verifiedState ?? "running"} · {runtime}
        </span>
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {before && <Checks checks={before.checks} title={`Before patch · exit ${before.exitCode}`} />}
        {after && <Checks checks={after.checks} title={`After patch · exit ${after.exitCode}`} />}
      </div>
    </div>
  );
}

function DiffCard({ diffs, patchText }: { diffs: FileDiff[]; patchText: string }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([patchText], { type: "text/x-diff" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "slumberops.patch";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="rounded-2xl bg-night-900/80 p-4 ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-white">🧩 Patch · {diffs.length} file(s)</h3>
        <button type="button" onClick={download} className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 ring-1 ring-white/10 hover:bg-white/10">
          Download .patch
        </button>
      </div>
      <div className="mt-3 space-y-2">
        {diffs.map((d, idx) => (
          <details key={d.path} open={idx === 0} className="rounded-xl bg-night-950 ring-1 ring-white/5">
            <summary className="cursor-pointer px-3 py-2 font-mono text-[11px] text-slate-300">
              {d.path} <span className="text-emerald-300">+{d.additions}</span> <span className="text-rose-300">−{d.deletions}</span>
            </summary>
            <pre className="max-h-64 overflow-auto px-3 pb-3 font-mono text-[10.5px] leading-relaxed">
              {d.diff.split("\n").map((l, i) => (
                <div
                  key={i}
                  className={
                    l.startsWith("+++") || l.startsWith("---")
                      ? "text-slate-500"
                      : l.startsWith("+")
                        ? "bg-emerald-500/10 text-emerald-200"
                        : l.startsWith("-")
                          ? "bg-rose-500/10 text-rose-200"
                          : l.startsWith("@@")
                            ? "text-indigo-300"
                            : "text-slate-400"
                  }
                >
                  {l || " "}
                </div>
              ))}
            </pre>
          </details>
        ))}
      </div>
    </div>
  );
}
