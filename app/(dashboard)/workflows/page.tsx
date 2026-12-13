"use client";

import Link from "next/link";
import { StatusMark } from "../../_components/icons";
import { type SessionRun, useRuns } from "../../_components/run-provider";
import { STEPS, deriveRun, formatDuration } from "../../_components/run-model";
import { EmptyState, PageHeader, Panel, PlannedNote, StatusBadge, Time } from "../../_components/ui";

function RunRow({ run }: { run: SessionRun }) {
  const v = deriveRun(run.events);
  const tone = run.connectionError || v.failed ? "failed" : v.finished ? "done" : "active";
  const label = tone === "failed" ? "Failed" : tone === "done" ? "Completed" : "Running";
  return (
    <li className="border-b border-rule/70 last:border-b-0">
      <Link href={`/runs/${run.runId}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors hover:bg-raise">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-text">{run.title}</span>
          <span className="block font-mono text-xs text-faint">{run.runId}</span>
        </span>
        <span className="flex gap-1" aria-label={`${v.doneCount} of ${STEPS.length} steps complete`}>
          {v.steps.map((s) => (
            <StatusMark key={s.key} status={s.status} size={14} />
          ))}
        </span>
        <StatusBadge tone={tone}>{label}</StatusBadge>
        <span className="w-20 text-right text-xs tabular-nums text-faint">{formatDuration(v.elapsedMs)}</span>
        <span className="hidden w-20 text-right text-xs text-faint sm:block">
          <Time iso={new Date(run.startedAt).toISOString()} />
        </span>
      </Link>
    </li>
  );
}

export default function WorkflowsPage() {
  const { active, history } = useRuns();
  const runs = [...(active && !history.some((h) => h.runId === active.runId) ? [active] : []), ...history];
  return (
    <>
      <PageHeader
        title="Workflows"
        description="Runs started from this browser, with full step detail, checks, code changes and previews."
        actions={<Link href="/#start" className="btn-primary">Start a run</Link>}
      />
      <Panel title="Runs in this session">
        {runs.length === 0 ? (
          <EmptyState title="No runs in this session yet" action={<Link href="/#start" className="btn-primary">Start a run</Link>}>
            Start a run and it appears here with live progress. Older runs are listed in the backlog.
          </EmptyState>
        ) : (
          <ul>{runs.map((r) => <RunRow key={r.runId} run={r} />)}</ul>
        )}
      </Panel>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="The SlumberOps workflow">
          <ol className="px-5 py-4">
            {STEPS.map((s, i) => (
              <li key={s.key} className="flex gap-3 pb-4 last:pb-0">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-rule text-xs tabular-nums text-muted">{i + 1}</span>
                <span>
                  <span className="block text-sm text-text">{s.title}</span>
                  <span className="block text-xs text-faint">{s.service}: {s.working.toLowerCase()}</span>
                </span>
              </li>
            ))}
          </ol>
        </Panel>
        <div className="space-y-3">
          <PlannedNote>
            Runs are executed in one pass on the server. Pause, resume and cancel are not supported by the backend yet, so those controls are not shown. You
            can run any finished workflow again from its page.
          </PlannedNote>
          <PlannedNote>
            Full detail is kept for the 15 most recent runs in this browser tab. Every run, from any browser, is also recorded on the{" "}
            <Link href="/backlog" className="text-accent hover:underline">backlog</Link>.
          </PlannedNote>
        </div>
      </div>
    </>
  );
}
