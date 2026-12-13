"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SearchIcon, StatusMark } from "../../_components/icons";
import { type ActivityList } from "../../_components/deployments";
import { humanizeUpdate, EmptyState, ErrorNote, PageHeader, Panel, SegmentedFilter, SkeletonRows, Time, useJson } from "../../_components/ui";

type Kind = "all" | "triage" | "agent" | "verification" | "deployment" | "failure";
const KIND_LABEL: Record<string, string> = { task: "Task", triage: "Triage", agent: "Agents", verification: "Verification", deployment: "Deployment", failure: "Failure", update: "Update" };

export default function ActivityPage() {
  const { data, error, loading, reload } = useJson<ActivityList>("/api/activity", 20000);
  const [kind, setKind] = useState<Kind>("all");
  const [query, setQuery] = useState("");
  const events = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.events ?? []).filter((e) => (kind === "all" || e.kind === kind) && (!q || `${e.text} ${e.task}`.toLowerCase().includes(q)));
  }, [data, kind, query]);

  return (
    <>
      <PageHeader title="Activity and logs" description="Every update posted to the task board by the latest 10 runs, newest first. Refreshes every 20 seconds." />
      <Panel
        title={
          <SegmentedFilter
            label="Filter by event type"
            value={kind}
            onChange={setKind}
            options={[
              { id: "all", label: "All" },
              { id: "triage", label: "Triage" },
              { id: "agent", label: "Agents" },
              { id: "verification", label: "Verification" },
              { id: "deployment", label: "Deployment" },
              { id: "failure", label: "Failures" },
            ]}
          />
        }
        actions={
          <label className="relative">
            <span className="sr-only">Search activity</span>
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="w-44 rounded-lg border border-rule bg-ink py-1.5 pl-8 pr-2.5 text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none" />
          </label>
        }
      >
        {loading ? (
          <SkeletonRows rows={8} />
        ) : error || data?.error ? (
          <ErrorNote title="Activity could not be loaded" detail={error ?? data?.error} onRetry={reload} />
        ) : events.length === 0 ? (
          <EmptyState title={data?.events.length ? "No events match these filters" : "No activity yet"} />
        ) : (
          <ol className="divide-y divide-rule/60" aria-live="polite">
            {events.map((e) => (
              <li key={e.id} className="flex gap-3 px-5 py-3">
                <span className="pt-0.5"><StatusMark status={e.kind === "failure" ? "failed" : "done"} size={14} /></span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm text-text">{humanizeUpdate(e.text)}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-faint">
                    <span>{KIND_LABEL[e.kind] ?? e.kind}</span>
                    {e.runId ? <Link href={`/runs/${e.runId}?task=${encodeURIComponent(e.taskId)}`} className="truncate hover:text-accent">{e.task}</Link> : <span className="truncate">{e.task}</span>}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-faint"><Time iso={e.createdAt} /></span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </>
  );
}
