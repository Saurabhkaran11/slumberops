"use client";

import Link from "next/link";
import { type DeploymentList, deploymentTone } from "../../_components/deployments";
import { useRuns } from "../../_components/run-provider";
import { RecentRuns, servicesList } from "../../_components/status";
import { type BoardList, EmptyState, Metric, PageHeader, Panel, SkeletonRows, StatusBadge, Time, useJson } from "../../_components/ui";

export default function OverviewPage() {
  const { health, active, running } = useRuns();
  const board = useJson<BoardList>("/api/backlog?limit=50", 15000);
  const deps = useJson<DeploymentList>("/api/deployments", 30000);
  const tasks = board.data?.tasks ?? [];
  const count = (s: string[]) => tasks.filter((t) => s.includes(t.state)).length;
  const services = health ? servicesList(health) : [];

  return (
    <>
      <PageHeader
        title="Overview"
        description="Everything SlumberOps has worked on recently, read live from the Vercel Board and Vercel Deployments."
        actions={
          <Link href="/#start" className="btn-primary">
            Start a run
          </Link>
        }
      />

      {running && active && (
        <Link href={`/runs/${active.runId}`} className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
          <span className="text-text">
            Running now: <span className="font-medium">{active.title}</span>
          </span>
          <span className="text-accent">View progress</span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Running" value={count(["claimed"])} hint="Claimed on the board right now" loading={board.loading} />
        <Metric label="Completed" value={count(["completed"])} hint={`Of the latest ${tasks.length} tasks`} loading={board.loading} />
        <Metric label="Failed" value={count(["failed", "canceled"])} hint="Open a run to see why" loading={board.loading} />
        <Metric
          label="Preview deployments"
          value={deps.data?.configured ? deps.data.deployments.length : "Off"}
          hint={deps.data?.configured ? "Latest 20 from Vercel" : "Set VERCEL_TOKEN to enable"}
          loading={deps.loading}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <RecentRuns feed={board.data} limit={8} />
        <div className="space-y-6">
          <Panel title="Agents and services" actions={<Link href="/agents" className="text-sm text-accent hover:underline">Details</Link>}>
            {health ? (
              <ul className="divide-y divide-rule/70">
                {services.map((s) => (
                  <li key={s.key} className="flex items-center gap-3 px-5 py-2.5">
                    <s.Icon className="text-faint" />
                    <span className="flex-1 text-sm text-text">{s.name}</span>
                    <StatusBadge tone={s.live ? "done" : "pending"}>{s.live ? "Live" : "Local stand-in"}</StatusBadge>
                  </li>
                ))}
              </ul>
            ) : (
              <SkeletonRows rows={5} />
            )}
          </Panel>
          <Panel title="Recent deployments" actions={<Link href="/deployments" className="text-sm text-accent hover:underline">View all</Link>}>
            {deps.loading ? (
              <SkeletonRows rows={3} />
            ) : !deps.data?.configured ? (
              <EmptyState title="Real deployments are off">Previews are served by the app itself until VERCEL_TOKEN is set.</EmptyState>
            ) : deps.data.deployments.length === 0 ? (
              <EmptyState title="No deployments yet">A full run of a web example publishes one.</EmptyState>
            ) : (
              <ul className="divide-y divide-rule/70">
                {deps.data.deployments.slice(0, 4).map((d) => {
                  const t = deploymentTone(d.state);
                  return (
                    <li key={d.id} className="flex items-center gap-3 px-5 py-2.5">
                      <a href={d.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-mono text-xs text-text hover:text-accent">
                        {d.url.replace("https://", "")}
                      </a>
                      <StatusBadge tone={t.tone}>{t.label}</StatusBadge>
                      <span className="hidden w-16 text-right text-xs text-faint sm:block">
                        <Time iso={d.createdAt} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
