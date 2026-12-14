"use client";

import type { IntegrationStatus } from "@/lib/types";
import Link from "next/link";
import { AgentIcon, BoardIcon, ChevronIcon, DeployIcon, SandboxIcon, StatusMark, WorkflowIcon } from "./icons";
import { type BoardList, Time, humanizeUpdate, taskTone } from "./ui";

export function servicesList(h: IntegrationStatus) {
  return [
    { key: "eve", name: "eve agent", role: "Sorts and prioritizes requests", live: h.eve.mode === "remote", detail: h.eve.detail, Icon: AgentIcon },
    { key: "board", name: "Vercel Board", role: "Tracks every task and update", live: h.board.mode === "vercel", detail: h.board.detail, Icon: BoardIcon },
    { key: "droid", name: "Factory Droids", role: "Write the fix", live: h.droid.mode !== "deterministic", detail: h.droid.detail, Icon: WorkflowIcon },
    { key: "sandbox", name: "Vercel Sandbox", role: "Runs checks in isolated VMs", live: h.sandbox.mode === "vercel", detail: h.sandbox.detail, Icon: SandboxIcon },
    { key: "deploy", name: "Vercel Deployments", role: "Publish previews", live: h.deploy.mode === "vercel-api", detail: h.deploy.detail, Icon: DeployIcon },
  ];
}

/** Compact header disclosure: configuration of each provider. Run-based health lives on the Overview. */
export function ServiceStatus({ health }: { health: IntegrationStatus | null }) {
  if (!health) return <span className="text-sm text-faint">Checking services…</span>;
  const list = servicesList(health);
  const hosted = list.filter((s) => s.live).length;
  const all = hosted === list.length;
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-rule px-3 py-1.5 text-sm text-muted transition-colors hover:text-text [&::-webkit-details-marker]:hidden">
        <span className={`h-2 w-2 rounded-full ${all ? "bg-pass" : "bg-warn"}`} aria-hidden />
        <span className="whitespace-nowrap">
          {hosted} of {list.length}
          <span className="hidden sm:inline"> providers configured</span>
        </span>
        <ChevronIcon className="rotate-90 transition-transform group-open:-rotate-90" />
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-rule bg-panel p-2 shadow-2xl shadow-[var(--shadow)]">
        <ul>
          {list.map((s) => (
            <li key={s.name} className="flex items-start gap-3 rounded-lg px-3 py-2.5">
              <StatusMark status={s.live ? "done" : "pending"} size={16} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-text">{s.name}</span>
                  <span className={`text-xs ${s.live ? "text-pass" : "text-muted"}`}>{s.live ? "Configured" : "Local fallback"}</span>
                </span>
                <span className="block text-xs text-faint">{s.role}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-rule px-3 pb-1 pt-2.5 text-xs text-faint">
          Configured means the server has credentials for the hosted provider. Whether recent runs actually used it is shown on{" "}
          <Link href="/overview" className="text-accent hover:underline">Overview</Link>.
        </p>
      </div>
    </details>
  );
}

export function RecentRuns({ feed, limit }: { feed: BoardList | null; limit?: number }) {
  return (
    <section aria-labelledby="recent-heading" className="rounded-xl border border-rule bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-3.5">
        <h2 id="recent-heading" className="text-sm font-semibold text-text">
          Recent runs
        </h2>
        <Link href="/backlog" className="text-sm text-accent hover:underline">
          View all
        </Link>
      </div>
      {!feed ? (
        <div className="space-y-3 px-5 py-4" role="status" aria-label="Loading runs">
          {[0, 1, 2].map((i) => (
            <span key={i} className="skeleton block h-5 rounded bg-raise" />
          ))}
        </div>
      ) : feed.tasks.length === 0 ? (
        <p className="px-5 py-6 text-sm text-faint">{feed.error ? `The board could not be read: ${feed.error}` : "No runs yet. Start one above and it will be listed here."}</p>
      ) : (
        <ul className="max-h-[32rem] overflow-y-auto">
          {(limit ? feed.tasks.slice(0, limit) : feed.tasks).map((t) => {
            const s = taskTone(t.state);
            return (
              <li key={t.id} className="border-b border-rule/70 last:border-b-0">
                <Link href={t.runId ? `/runs/${t.runId}?task=${encodeURIComponent(t.id)}` : `/backlog`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-raise">
                  <StatusMark status={s.tone === "warn" ? "pending" : s.tone} size={16} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-text">{t.title}</span>
                    <span className="block truncate text-xs text-faint">{t.last ? humanizeUpdate(t.last) : `${t.replies} updates`}</span>
                  </span>
                  <span className="hidden shrink-0 text-xs text-muted sm:block">{s.label}</span>
                  <span className="hidden w-20 shrink-0 text-right text-xs text-faint md:block">
                    <Time iso={t.updatedAt} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
