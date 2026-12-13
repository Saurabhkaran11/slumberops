"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { PipelineEvent } from "@/lib/types";
import { StatusMark } from "../../../_components/icons";
import { type Payload, useRuns } from "../../../_components/run-provider";
import { deriveRun } from "../../../_components/run-model";
import { RunScreen } from "../../../_components/run-view";
import { humanizeUpdate, type BoardList, EmptyState, ErrorNote, Panel, PlannedNote, SkeletonRows, StatusBadge, Time, absoluteTime, sourceLabel, taskTone } from "../../../_components/ui";

type Thread = {
  root: { id: string; text: string; createdAt: string | null; labels: Record<string, string>; state: string };
  replies: Array<{ id: string; text: string; createdAt: string | null; author: string | null }>;
};

export default function RunPage() {
  const { runId } = useParams<{ runId: string }>();
  const taskParam = useSearchParams().get("task");
  const router = useRouter();
  const { active, history, start } = useRuns();
  const session = active?.runId === runId ? active : history.find((r) => r.runId === runId);

  const [serverEvents, setServerEvents] = useState<PipelineEvent[] | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [looking, setLooking] = useState(!session);

  useEffect(() => {
    if (session) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/sleigh?runId=${encodeURIComponent(runId)}&after=-1`, { cache: "no-store" });
        const body = (await res.json()) as { events?: PipelineEvent[] };
        if (!cancelled && body.events?.length) return setServerEvents(body.events);
        let taskId = taskParam;
        if (!taskId) {
          const list = (await (await fetch("/api/backlog?limit=50", { cache: "no-store" })).json()) as BoardList;
          taskId = list.tasks.find((t) => t.runId === runId)?.id ?? null;
        }
        if (!taskId) throw new Error("No run or board task with this ID was found.");
        const th = await fetch(`/api/backlog/${encodeURIComponent(taskId)}`, { cache: "no-store" });
        const tb = (await th.json()) as Thread & { error?: string };
        if (!th.ok) throw new Error(tb.error ?? `HTTP ${th.status}`);
        if (!cancelled) setThread(tb);
      } catch (err) {
        if (!cancelled) setLookupError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLooking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [runId, session, taskParam]);

  const events = useMemo(() => session?.events ?? serverEvents ?? [], [session, serverEvents]);
  const view = useMemo(() => deriveRun(events), [events]);
  const startedEv = events.find((e) => e.type === "run.started");
  const startData = (startedEv?.data ?? {}) as { presetId?: string | null; repoUrl?: string | null; fastForward?: boolean };
  const payload: Payload = session?.payload ?? { presetId: startData.presetId ?? undefined, repoUrl: startData.repoUrl ?? undefined };
  const title = session?.title ?? startedEv?.message.replace(/:.*$/, "").replace(/^\S+\s/, "") ?? runId;

  const retry = async () => {
    const id = await start(payload, title);
    router.push(`/runs/${id}`);
  };

  if (session || serverEvents) {
    return (
      <RunScreen
        key={runId}
        title={title}
        facts={[
          ["Run ID", <code key="id" className="font-mono">{runId}</code>],
          ["Source", payload.presetId ? `Example: ${payload.presetId}` : payload.repoUrl ? payload.repoUrl.replace(/^https?:\/\/github\.com\//, "") : "Text request"],
          ["Started", startedEv ? absoluteTime(startedEv.at) : "Unknown"],
          ["Speed", startData.fastForward ? "Quick demo (local)" : "Full run (live services)"],
        ]}
        view={view}
        events={events}
        startedAt={session?.startedAt ?? (startedEv ? new Date(startedEv.at).getTime() : 0)}
        connectionError={session?.connectionError ?? null}
        onBack={() => router.push("/#start")}
        onRetry={retry}
      />
    );
  }

  if (looking) return <Panel title="Loading run"><SkeletonRows rows={5} /></Panel>;

  if (thread) {
    const s = taskTone(thread.root.state);
    const l = thread.root.labels;
    return (
      <div className="space-y-6">
        <Link href="/backlog" className="text-sm text-muted hover:text-text">
          Back to backlog
        </Link>
        <section className="rounded-xl border border-rule bg-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-text sm:text-2xl">{thread.root.text.split("\n")[0].replace(/\s+P[0-3]$/, "")}</h1>
            <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
          </div>
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
            {[
              ["Run ID", runId],
              ["Priority", l.priority ?? "None"],
              ["Source", sourceLabel(l.source ?? null)],
              ["Filed", absoluteTime(thread.root.createdAt)],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-1.5">
                <dt className="text-faint">{k}</dt>
                <dd className="text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <PlannedNote>
          Step-by-step detail, test results and diffs stay in the browser session that ran them. For this run, the Vercel Board keeps the audit trail
          below: every status update posted while it ran.
        </PlannedNote>
        <Panel title={`Board audit trail (${thread.replies.length} updates)`}>
          {thread.replies.length === 0 ? (
            <EmptyState title="No updates were posted to this task" />
          ) : (
            <ol className="px-5 py-4">
              {thread.replies.map((r, i) => {
                const failed = /^FAILED/i.test(r.text);
                return (
                  <li key={r.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < thread.replies.length - 1 && <span aria-hidden className="absolute left-[7px] top-5 h-full w-px bg-rule" />}
                    <StatusMark status={failed ? "failed" : "done"} size={16} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm text-text">{humanizeUpdate(r.text)}</p>
                      <p className="mt-0.5 text-xs text-faint">
                        <Time iso={r.createdAt} />
                        {r.author ? `, ${r.author}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </div>
    );
  }

  return (
    <Panel>
      <ErrorNote title="This run could not be found" detail={lookupError ?? undefined} />
      <EmptyState title="Runs stay available on the task board" action={<Link href="/backlog" className="btn-secondary">Open the backlog</Link>} />
    </Panel>
  );
}
