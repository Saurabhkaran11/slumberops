"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SearchIcon } from "../../_components/icons";
import { categoryLabel } from "../../_components/run-model";
import { humanizeUpdate, type BoardList, EmptyState, ErrorNote, PageHeader, Panel, PlannedNote, PriorityTag, SegmentedFilter, SkeletonRows, StatusBadge, Time, sourceLabel, taskTone, useJson } from "../../_components/ui";

type Filter = "all" | "queued" | "running" | "completed" | "failed";
type Sort = "updated" | "created" | "priority";
const FILTER_STATES: Record<Filter, string[] | null> = { all: null, queued: ["open"], running: ["claimed"], completed: ["completed"], failed: ["failed", "canceled"] };

export default function BacklogPage() {
  const { data, error, loading, reload } = useJson<BoardList>("/api/backlog?limit=50", 15000);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const tasks = useMemo(() => data?.tasks ?? [], [data]);

  const rows = useMemo(() => {
    const states = FILTER_STATES[filter];
    const q = query.trim().toLowerCase();
    return tasks
      .filter((t) => !states || states.includes(t.state))
      .filter((t) => !q || `${t.title} ${t.source ?? ""} ${t.category ?? ""} ${t.runId ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) =>
        sort === "priority"
          ? (a.priority ?? "P9").localeCompare(b.priority ?? "P9")
          : (sort === "created" ? (b.createdAt ?? "").localeCompare(a.createdAt ?? "") : (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")),
      );
  }, [tasks, filter, query, sort]);

  const countOf = (f: Filter) => (FILTER_STATES[f] ? tasks.filter((t) => FILTER_STATES[f]!.includes(t.state)).length : tasks.length);

  return (
    <>
      <PageHeader
        title="Backlog"
        description={`Every task SlumberOps has picked up, as recorded on the Vercel Board${data ? ` (#${data.channel}, ${data.mode === "vercel" ? "team board" : "this server's in-memory board"})` : ""}.`}
        actions={<Link href="/#start" className="btn-primary">Start a run</Link>}
      />
      <Panel
        title={
          <span className="flex flex-wrap items-center gap-3">
            <SegmentedFilter
              label="Filter by status"
              value={filter}
              onChange={setFilter}
              options={[
                { id: "all", label: "All", count: countOf("all") },
                { id: "queued", label: "Queued", count: countOf("queued") },
                { id: "running", label: "Running", count: countOf("running") },
                { id: "completed", label: "Completed", count: countOf("completed") },
                { id: "failed", label: "Failed", count: countOf("failed") },
              ]}
            />
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">Search tasks</span>
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tasks"
                className="w-48 rounded-lg border border-rule bg-ink py-1.5 pl-8 pr-2.5 text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-lg border border-rule bg-ink px-2 py-1.5 text-sm text-text focus:border-accent focus:outline-none">
                <option value="updated">Last updated</option>
                <option value="created">Newest</option>
                <option value="priority">Priority</option>
              </select>
            </label>
          </div>
        }
      >
        {loading ? (
          <SkeletonRows rows={6} />
        ) : error || data?.error ? (
          <ErrorNote title="The board could not be read" detail={error ?? data?.error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState title={tasks.length ? "No tasks match these filters" : "The backlog is empty"} action={tasks.length ? <button type="button" className="btn-secondary" onClick={() => { setFilter("all"); setQuery(""); }}>Clear filters</button> : <Link href="/#start" className="btn-primary">Start a run</Link>} />
        ) : (
          <>
            {/* Table on wide screens */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-rule text-xs text-faint">
                    <th scope="col" className="px-5 py-2.5 font-medium">Task</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Priority</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Source</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Created</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const s = taskTone(t.state);
                    return (
                      <tr key={t.id} className="border-b border-rule/60 last:border-b-0 hover:bg-raise/50">
                        <td className="max-w-md px-5 py-3">
                          <Link href={t.runId ? `/runs/${t.runId}?task=${encodeURIComponent(t.id)}` : "#"} className="block truncate font-medium text-text hover:text-accent">
                            {t.title}
                          </Link>
                          <span className="block truncate text-xs text-faint">{t.category ? categoryLabel(t.category) : ""}{t.last ? ` · ${humanizeUpdate(t.last)}` : ""}</span>
                        </td>
                        <td className="px-3 py-3"><PriorityTag priority={t.priority} /></td>
                        <td className="max-w-[12rem] truncate px-3 py-3 text-xs text-muted">{sourceLabel(t.source)}</td>
                        <td className="px-3 py-3"><StatusBadge tone={s.tone}>{s.label}</StatusBadge></td>
                        <td className="px-3 py-3 text-xs text-muted"><Time iso={t.createdAt} /></td>
                        <td className="px-5 py-3 text-right text-xs text-muted"><Time iso={t.updatedAt} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Cards on small screens */}
            <ul className="divide-y divide-rule/70 md:hidden">
              {rows.map((t) => {
                const s = taskTone(t.state);
                return (
                  <li key={t.id}>
                    <Link href={t.runId ? `/runs/${t.runId}?task=${encodeURIComponent(t.id)}` : "#"} className="block px-4 py-3">
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-text">{t.title}</span>
                        <PriorityTag priority={t.priority} />
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-faint">
                        <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                        <span>{sourceLabel(t.source)}</span>
                        <Time iso={t.updatedAt} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Panel>
      <div className="mt-4">
        <PlannedNote>
          A &ldquo;Needs review&rdquo; status and per-task test status are not tracked by the board yet, so they are not shown. Open a run to see its checks.
          Tasks filed before this release have no source label.
        </PlannedNote>
      </div>
    </>
  );
}
