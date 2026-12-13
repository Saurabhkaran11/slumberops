"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CheckResult, FileDiff, PipelineEvent } from "@/lib/types";
import { ArrowLeftIcon, ChevronIcon, DownloadIcon, ExternalIcon, StatusMark } from "./icons";
import { categoryLabel, formatDuration, type RunView, type StepView } from "./run-model";

type Props = {
  title: string;
  /** Key facts shown under the title (run ID, source, start time…). */
  facts?: Array<[string, React.ReactNode]>;
  view: RunView;
  events: PipelineEvent[];
  startedAt: number;
  connectionError: string | null;
  onBack: () => void;
  onRetry: () => void;
};

export function RunScreen({ title, facts, view, events, startedAt, connectionError, onBack, onRetry }: Props) {
  const running = !view.finished && !connectionError;
  const elapsed = useElapsed(startedAt, running, view.elapsedMs);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  const failingBefore = view.before?.checks.filter((c) => !c.pass).length ?? 0;
  const previewable = view.ship && view.ship.kind !== "patch-bundle";
  const patchText = view.diffs.map((d) => d.diff).join("\n\n");

  let headline: string;
  let detail: string;
  if (connectionError) {
    headline = "Lost connection to the run";
    detail = `${connectionError}. The run may still finish on the server. Try again to start a new one.`;
  } else if (view.failed) {
    headline = "The run stopped before finishing";
    detail = view.failure ?? "An unknown error occurred.";
  } else if (view.finished) {
    headline =
      failingBefore > 0
        ? `Fixed all ${failingBefore} failing check${failingBefore === 1 ? "" : "s"}, verified in ${view.after?.runtime === "vercel-sandbox" ? "a Vercel Sandbox" : "isolation"}`
        : "No problems found, so nothing was changed";
    detail = [
      view.before && view.after
        ? failingBefore > 0
          ? `${failingBefore} of ${view.before.checks.length} checks failed on the original code. All ${view.after.checks.length} pass after the fix.`
          : `All ${view.after.checks.length} checks pass on the original code.`
        : null,
      view.diffs.length ? `${view.diffs.length} file${view.diffs.length === 1 ? "" : "s"} changed.` : null,
      view.ship ? (view.ship.kind === "patch-bundle" ? "Download the patch to apply it to your repo." : "A preview of the fixed code is live.") : null,
    ]
      .filter(Boolean)
      .join(" ");
  } else {
    const active = view.steps[view.activeIndex];
    headline = active ? `${active.working}…` : "Starting…";
    detail = `Step ${Math.min(view.activeIndex + 1, view.steps.length)} of ${view.steps.length}. You can leave this page open; each update appears as it happens.`;
  }

  const tone = connectionError || view.failed ? "failed" : view.finished ? "done" : "active";

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        disabled={running}
        className="inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-text disabled:cursor-not-allowed disabled:opacity-50"
        title={running ? "Available when the run finishes" : undefined}
      >
        <ArrowLeftIcon /> Start another run
      </button>

      {/* Header + outcome */}
      <section aria-labelledby="run-title" className="rounded-xl border border-rule bg-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 id="run-title" ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight text-text focus:outline-none sm:text-2xl">
              {title}
            </h1>
            {view.workspace && <p className="mt-1 truncate text-sm text-faint">{view.workspace}</p>}
            {facts && facts.length > 0 && (
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex gap-1.5">
                    <dt className="text-faint">{k}</dt>
                    <dd className="text-muted">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <RunStatusTag tone={tone} elapsedMs={elapsed} />
        </div>

        <div className={`mt-5 rounded-lg border-l-4 py-1 pl-4 ${tone === "failed" ? "border-fail" : tone === "done" ? "border-pass" : "border-accent"}`} aria-live="polite">
          <p className="text-base font-medium text-text sm:text-lg">{headline}</p>
          <p className="mt-1 max-w-[70ch] text-sm text-muted">{detail}</p>
        </div>

        <Progress steps={view.steps} />

        {view.finished && (
          <div className="mt-5 flex flex-wrap gap-2">
            {view.failed || connectionError ? (
              <button type="button" onClick={onRetry} className="btn-primary">
                Try again
              </button>
            ) : (
              <>
                {view.ship && (
                  <a href={view.ship.previewUrl} target="_blank" rel="noopener noreferrer" className="btn-primary">
                    {view.ship.kind === "patch-bundle" ? "Open repository" : "Open preview"} <ExternalIcon />
                  </a>
                )}
                {view.diffs.length > 0 && (
                  <button type="button" onClick={() => downloadPatch(patchText)} className="btn-secondary">
                    <DownloadIcon /> Download patch
                  </button>
                )}
                {view.ship?.kind === "slumberops-preview" && (
                  <a href={`${view.ship.previewUrl}?v=before`} target="_blank" rel="noopener noreferrer" className="btn-secondary">
                    View original <ExternalIcon />
                  </a>
                )}
                <button type="button" onClick={onRetry} className="btn-ghost">
                  Run again
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {/* Steps */}
      <section aria-labelledby="steps-heading" className="rounded-xl border border-rule bg-panel">
        <h2 id="steps-heading" className="border-b border-rule px-5 py-3.5 text-sm font-semibold text-text">
          Steps
        </h2>
        <ol>
          {view.steps.map((s, i) => (
            <StepRow key={s.key} step={s} index={i} view={view} />
          ))}
        </ol>
      </section>

      {/* Evidence */}
      <Evidence view={view} events={events} previewable={!!previewable} running={running} />
    </div>
  );
}

function RunStatusTag({ tone, elapsedMs }: { tone: "done" | "failed" | "active"; elapsedMs: number }) {
  const label = tone === "done" ? "Completed" : tone === "failed" ? "Failed" : "Running";
  const cls = tone === "done" ? "border-pass/40 text-pass" : tone === "failed" ? "border-fail/40 text-fail" : "border-accent/40 text-accent";
  return (
    <span className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium ${cls}`}>
      <StatusMark status={tone} size={14} />
      {label}
      <span className="tabular-nums text-muted">{tone === "active" ? formatClock(elapsedMs) : formatDuration(elapsedMs)}</span>
    </span>
  );
}

function Progress({ steps }: { steps: StepView[] }) {
  const done = steps.filter((s) => s.status === "done").length;
  return (
    <div className="mt-5">
      <div className="flex gap-1" role="progressbar" aria-label="Steps completed" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        {steps.map((s) => (
          <span
            key={s.key}
            className={`h-1.5 flex-1 rounded-full ${
              s.status === "done" ? "bg-pass" : s.status === "failed" ? "bg-fail" : s.status === "active" ? "progress-active bg-accent/60" : "bg-rule"
            }`}
          />
        ))}
      </div>
      <p className="mt-2 text-xs text-faint">
        {done} of {steps.length} steps complete
      </p>
    </div>
  );
}

function StepRow({ step, index, view }: { step: StepView; index: number; view: RunView }) {
  // A failed step opens itself; after that the person's own toggle wins.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? step.status === "failed";
  const hasDetail = step.status === "done" || step.status === "failed";
  const statusWord = { done: "Done", active: "In progress", failed: "Failed", pending: "Waiting" }[step.status];

  return (
    <li className="border-b border-rule last:border-b-0">
      <button
        type="button"
        onClick={() => hasDetail && setToggled(!open)}
        aria-expanded={hasDetail ? open : undefined}
        aria-controls={`step-${step.key}`}
        disabled={!hasDetail}
        className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors enabled:hover:bg-raise disabled:cursor-default"
      >
        <StatusMark status={step.status} />
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-medium ${step.status === "pending" ? "text-faint" : "text-text"}`}>
            <span className="sr-only">
              Step {index + 1}, {statusWord}:{" "}
            </span>
            {step.title}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {step.status === "active" ? step.working : step.status === "pending" ? step.service : step.summary}
          </span>
        </span>
        <span className="hidden shrink-0 text-xs text-faint sm:block">
          {step.service}
          {step.mode && <ModeTag mode={step.mode} />}
        </span>
        <span className="w-14 shrink-0 text-right text-xs tabular-nums text-faint">{step.durationMs !== undefined ? formatDuration(step.durationMs) : ""}</span>
        <ChevronIcon className={`shrink-0 text-faint transition-transform ${open ? "rotate-90" : ""} ${hasDetail ? "" : "invisible"}`} />
      </button>
      {open && hasDetail && (
        <div id={`step-${step.key}`} className="px-5 pb-4 pl-[3.25rem] text-sm text-muted">
          <StepDetail step={step} view={view} />
        </div>
      )}
    </li>
  );
}

function ModeTag({ mode }: { mode: "live" | "local" }) {
  return (
    <span
      className={`ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium ${mode === "live" ? "bg-pass/12 text-pass" : "bg-rule text-muted"}`}
      title={mode === "live" ? "The hosted service ran this step" : "A local stand-in ran this step"}
    >
      {mode === "live" ? "Live" : "Local"}
    </span>
  );
}

function StepDetail({ step, view }: { step: StepView; view: RunView }) {
  if (step.status === "failed") return <p className="text-fail">{step.summary}</p>;
  switch (step.key) {
    case "triage": {
      const t = view.triage;
      if (!t) return null;
      return (
        <div className="space-y-2">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
            <dt className="text-faint">Priority</dt>
            <dd className="text-text">{t.priority}</dd>
            <dt className="text-faint">Type</dt>
            <dd className="text-text">{categoryLabel(t.category)}</dd>
            <dt className="text-faint">Confidence</dt>
            <dd className="text-text">{Math.round(t.confidence * 100)}%</dd>
          </dl>
          {t.items.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4">
              {t.items.slice(0, 6).map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    case "board":
      return view.boardTask ? (
        <p>
          Task <code className="font-mono text-xs text-text">{view.boardTask}</code> is claimed on the team board. Each step posts an update to its thread.
        </p>
      ) : (
        <p>The board was unavailable, so the run continued without a task record.</p>
      );
    case "reproduce":
      return view.before ? <CheckList checks={view.before.checks.filter((c) => !c.pass)} empty="Every check already passed." /> : null;
    case "fix":
      return (
        <div className="space-y-3">
          {view.notes.map((n) => (
            <div key={n.droid}>
              <p className="font-medium text-text">{n.droid === "diagnose-patch" ? "Fixing agent" : "Reviewing agent"}</p>
              <p className="mt-0.5 line-caccent-4 whitespace-pre-line">{n.text}</p>
            </div>
          ))}
        </div>
      );
    case "prove":
      return view.after ? (
        <p>
          {view.after.checks.length} of {view.after.checks.length} checks pass in {view.after.durationMs} ms
          {view.after.runtime === "vercel-sandbox" ? " inside an isolated Vercel Sandbox VM with no network access." : " in an isolated local process."}
        </p>
      ) : null;
    case "publish":
      return view.ship ? (
        <p>
          {view.ship.detail}.{" "}
          <a href={view.ship.previewUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
            {view.ship.kind === "patch-bundle" ? "Open repository" : "Open preview"}
          </a>
        </p>
      ) : null;
  }
}

function CheckList({ checks, empty }: { checks: CheckResult[]; empty: string }) {
  if (!checks.length) return <p>{empty}</p>;
  return (
    <ul className="space-y-1">
      {checks.map((c) => (
        <li key={c.name}>
          <span className="text-text">{c.name}</span>
          <span className="block text-xs text-faint">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

type Tab = "proof" | "changes" | "preview" | "log";

function Evidence({ view, events, previewable, running }: { view: RunView; events: PipelineEvent[]; previewable: boolean; running: boolean }) {
  const [tab, setTab] = useState<Tab>("proof");
  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: "proof", label: "Proof", count: view.after?.checks.length ?? view.before?.checks.length },
    { id: "changes", label: "Changes", count: view.diffs.length || undefined },
    ...(previewable ? [{ id: "preview" as Tab, label: "Preview" }] : []),
    { id: "log", label: "Activity log", count: events.length || undefined },
  ];
  return (
    <section aria-label="Results" className="rounded-xl border border-rule bg-panel">
      <div role="tablist" aria-label="Results" className="flex gap-5 overflow-x-auto border-b border-rule px-5">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            id={`rtab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`rpanel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 py-3 text-sm font-medium transition-colors ${
              tab === t.id ? "border-accent text-text" : "border-transparent text-muted hover:text-text"
            }`}
          >
            {t.label}
            {t.count !== undefined && <span className="rounded-full bg-rule px-1.5 text-[11px] tabular-nums text-muted">{t.count}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`rpanel-${tab}`} aria-labelledby={`rtab-${tab}`} className="p-5">
        {tab === "proof" && <ProofTable view={view} running={running} />}
        {tab === "changes" && <Changes diffs={view.diffs} running={running} />}
        {tab === "preview" && view.ship && (
          <iframe title="Preview of the fixed code" src={view.ship.previewUrl} className="h-[480px] w-full rounded-lg border border-rule bg-white" />
        )}
        {tab === "log" && <ActivityLog events={events} running={running} />}
      </div>
    </section>
  );
}

function ProofTable({ view, running }: { view: RunView; running: boolean }) {
  if (!view.before) return <Empty text={running ? "Checks run once the sandbox is ready. Results appear here." : "No checks ran for this run."} />;
  const afterByName = new Map((view.after?.checks ?? []).map((c) => [c.name, c]));
  return (
    <div className="overflow-x-auto">
      <p className="mb-3 text-sm text-muted">
        The same checks run on the original code and on the fixed code
        {view.before.runtime === "vercel-sandbox" ? ", each inside a fresh Vercel Sandbox VM." : ", each in an isolated process."}
      </p>
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-faint">
            <th scope="col" className="py-2 pr-4 font-medium">
              Check
            </th>
            <th scope="col" className="w-28 py-2 pr-4 font-medium">
              Before fix
            </th>
            <th scope="col" className="w-28 py-2 font-medium">
              After fix
            </th>
          </tr>
        </thead>
        <tbody>
          {view.before.checks.map((c) => {
            const a = afterByName.get(c.name);
            return (
              <tr key={c.name} className="border-b border-rule/60 align-top last:border-b-0">
                <td className="py-2.5 pr-4">
                  <span className="text-text">{c.name}</span>
                  <span className="mt-0.5 block text-xs text-faint">
                    {!c.pass && a?.pass ? `Before: ${c.detail}` : c.detail}
                  </span>
                </td>
                <td className="py-2.5 pr-4">
                  <Verdict pass={c.pass} />
                </td>
                <td className="py-2.5">{a ? <Verdict pass={a.pass} /> : <span className="text-xs text-faint">{running ? "Pending" : "Not run"}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Verdict({ pass }: { pass: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${pass ? "text-pass" : "text-fail"}`}>
      <StatusMark status={pass ? "done" : "failed"} size={16} />
      {pass ? "Pass" : "Fail"}
    </span>
  );
}

function Changes({ diffs, running }: { diffs: FileDiff[]; running: boolean }) {
  if (!diffs.length) return <Empty text={running ? "File changes appear here once the fix is verified." : "No files were changed."} />;
  const adds = diffs.reduce((n, d) => n + d.additions, 0);
  const dels = diffs.reduce((n, d) => n + d.deletions, 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {diffs.length} file{diffs.length === 1 ? "" : "s"} changed, <span className="text-pass">{adds} added</span> and <span className="text-fail">{dels} removed</span> lines
        </p>
        <button type="button" onClick={() => downloadPatch(diffs.map((d) => d.diff).join("\n\n"))} className="btn-secondary">
          <DownloadIcon /> Download patch
        </button>
      </div>
      {diffs.map((d, idx) => (
        <details key={d.path} open={idx === 0} className="overflow-hidden rounded-lg border border-rule bg-ink">
          <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-text">{d.path}</span>
            <span className="text-xs tabular-nums text-pass">+{d.additions}</span>
            <span className="text-xs tabular-nums text-fail">−{d.deletions}</span>
          </summary>
          <pre className="max-h-80 overflow-auto border-t border-rule py-2 font-mono text-xs leading-relaxed">
            {d.diff
              .split("\n")
              .filter((l) => !l.startsWith("+++") && !l.startsWith("---"))
              .map((l, i) => (
                <div
                  key={i}
                  className={`px-3 ${
                    l.startsWith("+") ? "bg-pass/10 text-text" : l.startsWith("-") ? "bg-fail/10 text-text" : l.startsWith("@@") ? "bg-raise text-faint" : "text-muted"
                  }`}
                >
                  {l || " "}
                </div>
              ))}
          </pre>
        </details>
      ))}
    </div>
  );
}

const SERVICE: Record<string, string> = {
  eve: "eve",
  board: "Board",
  "factory-droid": "Droid",
  "vercel-sandbox": "Sandbox",
  "vercel-deploy": "Deploy",
  slumberops: "App",
};

function ActivityLog({ events, running }: { events: PipelineEvent[]; running: boolean }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [events.length]);
  if (!events.length) return <Empty text="Waiting for the first update." />;
  return (
    <ol ref={ref} className="max-h-96 space-y-0.5 overflow-y-auto font-mono text-xs leading-relaxed">
      {events.map((e) => (
        <li key={e.seq} className={`grid grid-cols-[3.5rem_4.5rem_1fr] gap-2 rounded px-1 ${e.type === "run.failed" ? "bg-fail/10 text-fail" : "text-muted"}`}>
          <span className="tabular-nums text-faint">{(e.t / 1000).toFixed(1)}s</span>
          <span className="truncate text-faint">{e.service ? SERVICE[e.service] ?? e.service : ""}</span>
          <span className="break-words">{e.message}</span>
        </li>
      ))}
      {running && <li className="px-1 text-faint">Waiting for the next update…</li>}
    </ol>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-6 text-center text-sm text-faint">{text}</p>;
}

function downloadPatch(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/x-diff" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "slumberops.patch";
  a.click();
  URL.revokeObjectURL(url);
}

function formatClock(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function useElapsed(startedAt: number, running: boolean, serverMs: number) {
  const [now, setNow] = useState(() => startedAt);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);
  return useMemo(() => (running ? Math.max(serverMs, now - startedAt) : serverMs), [running, now, startedAt, serverMs]);
}
