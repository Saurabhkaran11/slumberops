"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { IntegrationStatus, PipelineEvent } from "@/lib/types";
import type { PresetSummary } from "./start-panel";

export type Payload = { presetId?: string; repoUrl?: string; tasks?: string };
export type SessionRun = { runId: string; title: string; payload: Payload; startedAt: number; events: PipelineEvent[]; connectionError: string | null };

type Ctx = {
  health: IntegrationStatus | null;
  healthError: boolean;
  presets: PresetSummary[];
  fastForward: boolean;
  setFastForward: (v: boolean) => void;
  /** The run currently streaming (or the last one started), plus runs finished in this browser session. */
  active: SessionRun | null;
  history: SessionRun[];
  running: boolean;
  /** Starts a run; resolves with its runId once the server has accepted it. */
  start: (payload: Payload, title: string) => Promise<string>;
};

const RunContext = createContext<Ctx | null>(null);
const HISTORY_KEY = "slumberops.session-runs";
const SPEED_KEY = "slumberops.fast-forward";

export function RunProvider({ children }: { children: React.ReactNode }) {
  const [health, setHealth] = useState<IntegrationStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [fastForward, setFastForwardState] = useState(false);
  const [active, setActive] = useState<SessionRun | null>(null);
  const [history, setHistory] = useState<SessionRun[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { status: IntegrationStatus; presets: PresetSummary[] }) => {
        setHealth(d.status);
        setPresets(d.presets);
      })
      .catch(() => setHealthError(true));
    try {
      const saved = sessionStorage.getItem(HISTORY_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from sessionStorage
      if (saved) setHistory(JSON.parse(saved) as SessionRun[]);
      if (localStorage.getItem(SPEED_KEY) === "1") setFastForwardState(true);
    } catch {
      /* storage unavailable: start empty */
    }
  }, []);

  const setFastForward = useCallback((v: boolean) => {
    setFastForwardState(v);
    try {
      localStorage.setItem(SPEED_KEY, v ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, []);

  const finishRun = useCallback((run: SessionRun) => {
    setHistory((prev) => {
      const next = [run, ...prev.filter((r) => r.runId !== run.runId)].slice(0, 15);
      try {
        sessionStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* quota: keep in memory only */
      }
      return next;
    });
  }, []);

  const start = useCallback(
    (payload: Payload, title: string) =>
      new Promise<string>((resolve, reject) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        const startedAt = Date.now();
        let run: SessionRun | null = null;
        let lastSeq = -1;
        let finished = false;

        const ingest = (e: PipelineEvent) => {
          if (!run) {
            run = { runId: e.runId, title, payload, startedAt, events: [], connectionError: null };
            resolve(e.runId);
          }
          if (run.events.some((p) => p.seq === e.seq)) return;
          run = { ...run, events: [...run.events, e].sort((a, b) => a.seq - b.seq) };
          lastSeq = Math.max(lastSeq, e.seq);
          if (e.type === "run.completed" || e.type === "run.failed") {
            finished = true;
            finishRun(run);
          }
          setActive(run);
        };

        const poll = async () => {
          if (!run) return false;
          for (let i = 0; i < 300 && !controller.signal.aborted; i++) {
            await new Promise((r) => setTimeout(r, 1000));
            const res = await fetch(`/api/sleigh?runId=${encodeURIComponent(run.runId)}&after=${lastSeq}`, { cache: "no-store" });
            if (!res.ok) return false;
            const { events } = (await res.json()) as { events: PipelineEvent[] };
            events.forEach(ingest);
            if (finished) return true;
          }
          return false;
        };

        (async () => {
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
                if (data) ingest(JSON.parse(data) as PipelineEvent);
              }
            }
            if (!finished && !(await poll())) throw new Error("The update stream ended before the run finished");
          } catch (err) {
            if (controller.signal.aborted) return;
            if (!finished && run && (await poll().catch(() => false))) return;
            const message = err instanceof Error ? err.message : String(err);
            const current = run as SessionRun | null; // assigned inside ingest(); TS cannot see that
            if (!current) return reject(new Error(message));
            run = { ...current, connectionError: message };
            setActive(run);
          }
        })();
      }),
    [fastForward, finishRun],
  );

  const running = !!active && !active.connectionError && !active.events.some((e) => e.type === "run.completed" || e.type === "run.failed");
  const value = useMemo(
    () => ({ health, healthError, presets, fastForward, setFastForward, active, history, running, start }),
    [health, healthError, presets, fastForward, setFastForward, active, history, running, start],
  );
  return <RunContext.Provider value={value}>{children}</RunContext.Provider>;
}

export function useRuns() {
  const ctx = useContext(RunContext);
  if (!ctx) throw new Error("useRuns must be used inside <RunProvider>");
  return ctx;
}
