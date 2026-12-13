"use client";

import type { IntegrationStatus } from "@/lib/types";
import { ChevronIcon, StatusMark } from "./icons";

export type BoardFeed = {
  mode: "vercel" | "local-memory";
  channel: string;
  error?: string;
  tasks: Array<{ id: string; text: string; labels: Record<string, string>; state: string; replies: number; last: string }>;
};

export function servicesList(h: IntegrationStatus) {
  return [
    { name: "eve agent", role: "Sorts and prioritizes requests", live: h.eve.mode === "remote", detail: h.eve.detail },
    { name: "Vercel Board", role: "Tracks every task and update", live: h.board.mode === "vercel", detail: h.board.detail },
    { name: "Factory Droids", role: "Write the fix", live: h.droid.mode !== "deterministic", detail: h.droid.detail },
    { name: "Vercel Sandbox", role: "Runs checks in isolated VMs", live: h.sandbox.mode === "vercel", detail: h.sandbox.detail },
    { name: "Vercel Deployments", role: "Publish previews", live: h.deploy.mode === "vercel-api", detail: h.deploy.detail },
  ];
}

/** Compact header disclosure: one status line, details on demand. */
export function ServiceStatus({ health }: { health: IntegrationStatus | null }) {
  if (!health) return <span className="text-sm text-faint">Checking services…</span>;
  const list = servicesList(health);
  const live = list.filter((s) => s.live).length;
  const all = live === list.length;
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-rule px-3 py-1.5 text-sm text-muted transition-colors hover:text-text [&::-webkit-details-marker]:hidden">
        <span className={`h-2 w-2 rounded-full ${all ? "bg-pass" : "bg-lamp"}`} aria-hidden />
        {all ? "All services live" : `${live} of ${list.length} services live`}
        <ChevronIcon className="rotate-90 transition-transform group-open:-rotate-90" />
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-rule bg-panel p-2 shadow-2xl shadow-black/40">
        <ul>
          {list.map((s) => (
            <li key={s.name} className="flex items-start gap-3 rounded-lg px-3 py-2.5">
              <StatusMark status={s.live ? "done" : "pending"} size={16} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-text">{s.name}</span>
                  <span className={`text-xs ${s.live ? "text-pass" : "text-muted"}`}>{s.live ? "Live" : "Local stand-in"}</span>
                </span>
                <span className="block text-xs text-faint">{s.role}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-rule px-3 pb-1 pt-2.5 text-xs text-faint">
          A service shown as a local stand-in runs the same step on this server, so a run never stalls.
        </p>
      </div>
    </details>
  );
}

/** Board messages are markdown; show them as plain text. */
const plain = (t: string) => t.replace(/[`*_]/g, "").replace(/\s+/g, " ").trim();

const STATE_LABEL: Record<string, { label: string; tone: "done" | "failed" | "active" }> = {
  completed: { label: "Completed", tone: "done" },
  failed: { label: "Failed", tone: "failed" },
  canceled: { label: "Canceled", tone: "failed" },
};

export function RecentRuns({ feed }: { feed: BoardFeed | null }) {
  return (
    <section aria-labelledby="recent-heading" className="rounded-xl border border-rule bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-3.5">
        <h2 id="recent-heading" className="text-sm font-semibold text-text">
          Recent runs
        </h2>
        {feed && (
          <span className="text-xs text-faint">
            {feed.mode === "vercel" ? "From the team's Vercel Board" : "From this server's in-memory board"}, #{feed.channel}
          </span>
        )}
      </div>
      {!feed ? (
        <p className="px-5 py-6 text-sm text-faint">Loading runs…</p>
      ) : feed.tasks.length === 0 ? (
        <p className="px-5 py-6 text-sm text-faint">{feed.error ? `The board could not be read: ${feed.error}` : "No runs yet. Start one above and it will be listed here."}</p>
      ) : (
        <ul>
          {feed.tasks.slice(0, 8).map((t) => {
            const s = STATE_LABEL[t.state] ?? { label: "In progress", tone: "active" as const };
            return (
              <li key={t.id} className="flex items-center gap-3 border-b border-rule/70 px-5 py-3 last:border-b-0">
                <StatusMark status={s.tone} size={16} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-text">{plain(t.text)}</span>
                  <span className="block truncate text-xs text-faint">{t.last ? plain(t.last) : `${t.replies} updates`}</span>
                </span>
                <span className="hidden shrink-0 text-xs text-muted sm:block">{s.label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
