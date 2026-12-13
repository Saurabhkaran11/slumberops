"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IntegrationStatus, PipelineEvent } from "@/lib/types";
import { MoonIcon } from "./_components/icons";
import { deriveRun, STEPS } from "./_components/run-model";
import { RunScreen } from "./_components/run-view";
import { StartPanel, type PresetSummary } from "./_components/start-panel";
import { RecentRuns, ServiceStatus, type BoardFeed } from "./_components/status";

type Payload = { presetId?: string; repoUrl?: string; tasks?: string };
type ActiveRun = { title: string; payload: Payload; startedAt: number };

export default function Home() {
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [health, setHealth] = useState<IntegrationStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [fastForward, setFastForward] = useState(false);
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [run, setRun] = useState<ActiveRun | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [boardFeed, setBoardFeed] = useState<BoardFeed | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { status: IntegrationStatus; presets: PresetSummary[] }) => {
        setHealth(d.status);
        setPresets(d.presets);
      })
      .catch(() => setHealthError(true));
  }, []);

  const refreshBoard = useCallback(() => {
    fetch("/api/backlog", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: BoardFeed) => setBoardFeed(d))
      .catch(() => undefined);
  }, []);
  useEffect(() => refreshBoard(), [refreshBoard]);

  const view = useMemo(() => deriveRun(events), [events]);
  useEffect(() => {
    if (view.finished) refreshBoard();
  }, [view.finished, refreshBoard]);

  const ingest = useCallback((e: PipelineEvent) => {
    setEvents((prev) => (prev.some((p) => p.seq === e.seq) ? prev : [...prev, e].sort((a, b) => a.seq - b.seq)));
  }, []);

  /** Polling fallback if the stream drops mid-run (1 s cadence). */
  const poll = useCallback(
    async (runId: string, after: number) => {
      let cursor = after;
      for (let i = 0; i < 300; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const res = await fetch(`/api/sleigh?runId=${encodeURIComponent(runId)}&after=${cursor}`, { cache: "no-store" });
        if (!res.ok) return false;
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
    async (payload: Payload, title: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setEvents([]);
      setConnectionError(null);
      setRun({ title, payload, startedAt: Date.now() });
      window.scrollTo({ top: 0 });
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
        if (!finished) throw new Error("The update stream ended before the run finished");
      } catch (err) {
        if (controller.signal.aborted) return;
        if (runId && !finished && (await poll(runId, lastSeq).catch(() => false))) return;
        setConnectionError(err instanceof Error ? err.message : String(err));
      }
    },
    [fastForward, ingest, poll],
  );

  const back = () => {
    abortRef.current?.abort();
    setRun(null);
    setEvents([]);
    setConnectionError(null);
  };
  const running = !!run && !view.finished && !connectionError;

  return (
    <div className="min-h-full">
      <header className="border-b border-rule/70">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button type="button" onClick={() => !running && back()} className="flex items-center gap-2 text-text" aria-label="SlumberOps home">
            <MoonIcon width={20} height={20} className="text-lamp" />
            <span className="text-base font-semibold tracking-tight">SlumberOps</span>
          </button>
          {healthError ? <span className="text-sm text-fail">Services unreachable</span> : <ServiceStatus health={health} />}
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        {run ? (
          <RunScreen
            key={run.startedAt}
            title={run.title}
            view={view}
            events={events}
            startedAt={run.startedAt}
            connectionError={connectionError}
            onBack={back}
            onRetry={() => start(run.payload, run.title)}
          />
        ) : (
          <>
            <div className="max-w-2xl">
              <h1 className="text-3xl font-semibold leading-tight tracking-tight text-text sm:text-[2.6rem]">
                Hand off a backlog task.
                <br />
                Get back a tested fix.
              </h1>
              <p className="mt-4 text-base text-muted sm:text-lg">
                Describe a bug or point at a repo. AI agents write the fix, an isolated sandbox proves it works, and you get a preview link and a
                patch.
              </p>
            </div>

            <StartPanel
              presets={presets}
              fastForward={fastForward}
              onSpeedChange={setFastForward}
              busy={running}
              onRunPreset={(p) => start({ presetId: p.id }, p.title)}
              onRunCustom={(repoUrl, tasks) =>
                start({ repoUrl: repoUrl || undefined, tasks: tasks || undefined }, repoUrl ? repoUrl.replace(/^https?:\/\/github\.com\//, "") : tasks.split("\n")[0].slice(0, 80))
              }
            />

            <HowItWorks />
          </>
        )}

        <RecentRuns feed={boardFeed} />
      </main>

      <footer className="border-t border-rule/70">
        <div className="mx-auto flex max-w-4xl flex-wrap justify-between gap-2 px-4 py-6 text-xs text-faint sm:px-6">
          <span>Built for Sleigh the Backlog, a Vercel, Factory and Orion hackathon.</span>
          <a href="https://github.com/Saurabhkaran11/slumberops" className="hover:text-text" target="_blank" rel="noopener noreferrer">
            Source and setup guide
          </a>
        </div>
      </footer>
    </div>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-heading">
      <h2 id="how-heading" className="text-sm font-semibold text-text">
        What happens in a run
      </h2>
      <ol className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-rule text-xs tabular-nums text-muted">{i + 1}</span>
            <span>
              <span className="block text-sm text-text">{s.title}</span>
              <span className="block text-xs text-faint">{s.service}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
