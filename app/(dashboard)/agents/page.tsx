"use client";

import Link from "next/link";
import { useRuns } from "../../_components/run-provider";
import { servicesList } from "../../_components/status";
import { type BoardList, PageHeader, Panel, SkeletonRows, StatusBadge, Time, useJson } from "../../_components/ui";

const DETAIL: Record<string, { purpose: string; does: string[] }> = {
  eve: { purpose: "Triage agent", does: ["Reads the request", "Sets priority and category", "Splits it into a fix task and a review task"] },
  board: { purpose: "Task tracker", does: ["Files and claims each task", "Records every step as a threaded update", "Marks the task completed or failed"] },
  droid: { purpose: "Coding agents (two in parallel)", does: ["Fixing agent: reproduces and patches the bugs", "Reviewing agent: audits root causes and regression risk"] },
  sandbox: { purpose: "Verification VM", does: ["Runs the checks on the original code", "Runs them again on the fix, with no network access"] },
  deploy: { purpose: "Preview publisher", does: ["Deploys the fixed site as a Vercel preview"] },
};

export default function AgentsPage() {
  const { health } = useRuns();
  const board = useJson<BoardList>("/api/backlog?limit=50", 30000);
  const tasks = board.data?.tasks ?? [];
  const lastActivity = tasks.reduce<string | null>((m, t) => (t.updatedAt && (!m || t.updatedAt > m) ? t.updatedAt : m), null);

  return (
    <>
      <PageHeader title="AI agents" description="Who does what in a run. Every run uses all of them in order, so their task counts match the backlog." />
      {!health ? (
        <Panel><SkeletonRows rows={5} /></Panel>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {servicesList(health).map((s) => (
            <li key={s.key} className="rounded-xl border border-rule bg-panel p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg border border-rule bg-ink text-accent"><s.Icon width={18} height={18} /></span>
                  <span>
                    <span className="block font-medium text-text">{s.name}</span>
                    <span className="block text-xs text-faint">{DETAIL[s.key].purpose}</span>
                  </span>
                </span>
                <StatusBadge tone={s.live ? "done" : "pending"}>{s.live ? "Configured" : "Local fallback"}</StatusBadge>
              </div>
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">
                {DETAIL[s.key].does.map((d) => <li key={d}>{d}</li>)}
              </ul>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-rule pt-4 text-sm">
                <div>
                  <dt className="text-xs text-faint">Tasks handled</dt>
                  <dd className="tabular-nums text-text">{board.loading ? "…" : tasks.length}</dd>
                </div>
                <div>
                  <dt className="text-xs text-faint">Last activity</dt>
                  <dd className="text-text">{board.loading ? "…" : <Time iso={lastActivity} />}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-faint">{s.detail}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-sm text-muted">
        Agent output for each run is in its step list and activity log.{" "}
        <Link href="/activity" className="text-accent hover:underline">See recent activity</Link>
      </p>
    </>
  );
}
