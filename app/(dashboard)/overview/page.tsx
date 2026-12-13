"use client";

import type { RunSummary } from "@/lib/board-read";
import Link from "next/link";
import { useMemo, useState } from "react";
import { type Deployment, type DeploymentList, deploymentTone } from "../../_components/deployments";
import { HEALTH_DOT, HEALTH_LABEL, type HealthState, serviceHealth } from "../../_components/health";
import { ExternalIcon, InfoIcon, LinkIcon, StatusMark } from "../../_components/icons";
import { useRuns } from "../../_components/run-provider";
import { formatDuration } from "../../_components/run-model";
import {
  EmptyState,
  ErrorNote,
  PageHeader,
  Panel,
  PriorityTag,
  SegmentedFilter,
  Skeleton,
  SkeletonRows,
  StatusBadge,
  Time,
  Tooltip,
  sourceLabel,
  taskTone,
  useJson,
} from "../../_components/ui";

type RunList = { mode: string; runs: RunSummary[]; error?: string };
type Range = "24h" | "7d" | "all";
const RANGE_MS: Record<Range, number> = { "24h": 86_400_000, "7d": 7 * 86_400_000, all: Number.POSITIVE_INFINITY };

export default function OverviewPage() {
  const { health, healthError, active, running } = useRuns();
  const runs = useJson<RunList>("/api/runs?limit=20", 20000);
  const deps = useJson<DeploymentList>("/api/deployments", 30000);
  const [range, setRange] = useState<Range>("7d");
  const [now, setNow] = useState(() => Date.now());

  const all = runs.data?.runs ?? null;
  const inRange = <T,>(items: T[], at: (x: T) => string | null) =>
    items.filter((x) => {
      const t = Date.parse(at(x) ?? "");
      return Number.isFinite(t) && now - t <= RANGE_MS[range];
    });
  const scoped = all ? inRange(all, (r) => r.createdAt) : [];
  const depScoped = deps.data?.configured ? inRange(deps.data.deployments, (d) => d.createdAt) : [];
  const services = useMemo(
    () => serviceHealth(health, all, { healthError, boardError: Boolean(runs.error || runs.data?.error), boardMode: runs.data?.mode }),
    [health, all, healthError, runs.error, runs.data],
  );
  const metricsLoading = runs.loading && !runs.data;

  return (
    <>
      <PageHeader
        title="Overview"
        description="What SlumberOps has worked on, read from the Vercel Board and the Vercel Deployments API. Nothing here is sample data."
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

      <ServiceHealthStrip services={services} />

      <section aria-labelledby="metrics-heading" className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="metrics-heading" className="text-base font-semibold text-text">
            Summary
          </h2>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-faint sm:inline">Latest 20 runs on the board</span>
            <SegmentedFilter
              label="Time range"
              value={range}
              onChange={(v) => {
                setRange(v);
                setNow(Date.now());
              }}
              options={[
                { id: "24h", label: "24 hours" },
                { id: "7d", label: "7 days" },
                { id: "all", label: "All" },
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <MetricCard label="Running" value={scoped.filter((r) => r.state === "claimed").length} loading={metricsLoading} definition="Runs whose board task is claimed and not yet completed or failed." />
          <MetricCard label="Verified" value={scoped.filter((r) => r.verification).length} loading={metricsLoading} definition="Runs whose checks all passed after the fix, in Vercel Sandbox or locally." />
          <MetricCard label="Failed" value={scoped.filter((r) => r.state === "failed" || r.state === "canceled").length} loading={metricsLoading} definition="Runs that stopped with an error. Open one to see the reason." tone="fail" />
          <MetricCard label="Awaiting review" value="—" definition="Not tracked. SlumberOps has no review or approval step yet, so this cannot be counted." muted />
          <MetricCard
            label="Preview deployments"
            value={deps.data?.configured ? depScoped.filter((d) => d.state === "READY").length : deps.data ? "Off" : "—"}
            loading={deps.loading && !deps.data}
            definition={deps.data?.configured ? "Vercel preview deployments in the Ready state, from the Vercel API (latest 20)." : "Real deployments are off until VERCEL_TOKEN is set."}
          />
        </div>
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="runs-heading">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 id="runs-heading" className="text-base font-semibold text-text">
              Recent runs
            </h2>
            <Link href="/backlog" className="text-sm text-accent hover:underline">
              View all
            </Link>
          </div>
          {runs.loading && !runs.data ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-36 w-full rounded-xl" />
              ))}
            </div>
          ) : runs.error || runs.data?.error ? (
            <ErrorNote title="The board could not be read" detail={runs.error ?? runs.data?.error} onRetry={runs.reload} />
          ) : !all?.length ? (
            <div className="rounded-xl border border-rule bg-panel">
              <EmptyState title="No runs yet" action={<Link href="/#start" className="btn-primary">Start a run</Link>}>
                Each run you start is filed on the board and listed here.
              </EmptyState>
            </div>
          ) : (
            <ul className="space-y-3">
              {all.slice(0, 8).map((r) => (
                <RunCard key={r.id} run={r} />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="deps-heading">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 id="deps-heading" className="text-base font-semibold text-text">
              Recent deployments
            </h2>
            <Link href="/deployments" className="text-sm text-accent hover:underline">
              View all
            </Link>
          </div>
          {deps.loading && !deps.data ? (
            <Panel>
              <SkeletonRows rows={3} />
            </Panel>
          ) : deps.data?.error ? (
            <ErrorNote title="Deployments could not be loaded" detail={deps.data.error} onRetry={deps.reload} />
          ) : !deps.data?.configured ? (
            <Panel>
              <EmptyState title="Real deployments are off">Previews are served by the app itself until VERCEL_TOKEN is set.</EmptyState>
            </Panel>
          ) : deps.data.deployments.length === 0 ? (
            <Panel>
              <EmptyState title="No deployments yet">A full run of a web example publishes one.</EmptyState>
            </Panel>
          ) : (
            <>
              <ul className="space-y-3">
                {deps.data.deployments.slice(0, 4).map((d) => (
                  <DeploymentCard key={d.id} d={d} project={deps.data!.project} />
                ))}
              </ul>
              <p className="mt-3 text-xs text-faint">
                If Deployment Protection is on for {deps.data.project}, visitors who are not signed in to Vercel are asked to log in.
              </p>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function ServiceHealthStrip({ services }: { services: ReturnType<typeof serviceHealth> }) {
  const counts = services.reduce<Partial<Record<HealthState, number>>>((a, s) => ({ ...a, [s.state]: (a[s.state] ?? 0) + 1 }), {});
  const summary = (Object.keys(HEALTH_LABEL) as HealthState[])
    .filter((k) => counts[k])
    .map((k) => `${counts[k]} ${HEALTH_LABEL[k].toLowerCase()}`)
    .join(", ");
  return (
    <section aria-labelledby="health-heading" className="rounded-xl border border-rule bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-4 py-3 sm:px-5">
        <h2 id="health-heading" className="text-sm font-semibold text-text">
          Service health <span className="ml-1 font-normal text-faint">{summary}</span>
        </h2>
        <Link href="/integrations" className="text-sm text-accent hover:underline">
          Integration details
        </Link>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {services.map((s) => (
          <li key={s.key} className="flex items-start gap-2.5 px-4 py-3 sm:px-5" title={s.why}>
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${HEALTH_DOT[s.state]}`} aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-text">{s.name}</span>
              <span className={`block text-xs ${s.state === "connected" ? "text-pass" : s.state === "degraded" ? "text-warn" : s.state === "disconnected" ? "text-fail" : "text-muted"}`}>
                {HEALTH_LABEL[s.state]}
              </span>
              <span className="mt-0.5 hidden text-xs text-faint sm:block">{s.why}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MetricCard({ label, value, definition, loading, muted, tone }: { label: string; value: React.ReactNode; definition: string; loading?: boolean; muted?: boolean; tone?: "fail" }) {
  return (
    <div className="rounded-xl border border-rule bg-panel px-4 py-4">
      <p className="flex items-center gap-1.5 text-sm text-muted">
        {label}
        <Tooltip label={definition}>
          <InfoIcon className="text-faint" aria-label={`What ${label} means`} />
        </Tooltip>
      </p>
      {loading ? (
        <Skeleton className="mt-2 h-8 w-14" />
      ) : (
        <p className={`mt-1 text-3xl font-semibold tabular-nums tracking-tight ${muted ? "text-faint" : tone === "fail" && value !== 0 ? "text-fail" : "text-text"}`}>{value}</p>
      )}
      <p className="mt-1 text-xs leading-snug text-faint">{definition}</p>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="truncate text-sm text-text">{children}</dd>
    </div>
  );
}

const NOT_RECORDED = <span className="text-faint">Not recorded</span>;

function RunCard({ run: r }: { run: RunSummary }) {
  const s = taskTone(r.state);
  const href = r.runId ? `/runs/${r.runId}?task=${encodeURIComponent(r.id)}` : "/backlog";
  const repo = r.repo ?? (r.source ? sourceLabel(r.source) : null);
  const preview = r.outcome && (r.outcome.kind === "vercel-deployment" || r.outcome.kind === "built-in-preview") ? r.outcome : null;
  return (
    <li className="relative rounded-xl border border-rule bg-panel px-4 py-4 transition-colors focus-within:border-accent hover:border-accent/50 sm:px-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5">
          <StatusMark status={s.tone === "warn" ? "pending" : s.tone} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={href} className="truncate text-sm font-semibold text-text after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
              {r.title}
            </Link>
            <PriorityTag priority={r.priority} />
          </div>
          <p className="mt-0.5 text-xs text-faint">
            Updated <Time iso={r.updatedAt} />
          </p>
        </div>
        <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
      </div>

      {r.failure && <p className="mt-3 line-clamp-2 rounded-md bg-fail/10 px-3 py-2 text-xs text-fail">{r.failure}</p>}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
        <Fact label="Repository">{repo ?? NOT_RECORDED}</Fact>
        <Fact label="Branch">{r.branch ?? NOT_RECORDED}</Fact>
        <Fact label="Tests">
          {r.verification ? (
            <span className="text-pass">
              {r.verification.passed}/{r.verification.total} pass{" "}
              <span className="text-faint">{r.verification.runtime === "vercel-sandbox" ? "in Vercel Sandbox" : "locally"}</span>
            </span>
          ) : r.state === "failed" ? (
            <span className="text-fail">Not verified</span>
          ) : (
            NOT_RECORDED
          )}
        </Fact>
        <Fact label="Duration">{r.durationMs != null ? formatDuration(r.durationMs) : r.state === "claimed" ? "Running" : NOT_RECORDED}</Fact>
        <Fact label="Changed files">
          {r.filesChanged != null ? (
            <>
              {r.filesChanged}
              {r.lines && <span className="text-faint"> (+{r.lines.added} −{r.lines.removed})</span>}
            </>
          ) : (
            NOT_RECORDED
          )}
        </Fact>
        <Fact label="Pull request">
          <span className="text-faint" title="SlumberOps produces a verified patch; it does not open pull requests yet.">None (patch only)</span>
        </Fact>
      </dl>

      <div className="relative z-10 mt-3 flex flex-wrap items-center gap-2 border-t border-rule/70 pt-3 text-sm">
        {preview ? (
          <a href={preview.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-accent hover:underline">
            {preview.kind === "vercel-deployment" ? "Open Vercel preview" : "Open built-in preview"} <ExternalIcon />
          </a>
        ) : r.outcome?.kind === "patch" || r.outcome?.kind === "repository-link" ? (
          <span className="text-muted">
            Patch ready, not deployed.{" "}
            <a href={r.outcome.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
              Repository
            </a>
          </span>
        ) : (
          <span className="text-faint">No preview deployment</span>
        )}
        {preview?.kind === "built-in-preview" && (
          <Tooltip label="Served by the SlumberOps app itself (local fallback), not a separate Vercel deployment.">
            <InfoIcon className="text-faint" aria-label="About built-in previews" />
          </Tooltip>
        )}
      </div>
    </li>
  );
}

function readableHost(url: string) {
  const host = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return host.replace(/-[a-z0-9]+-projects\.vercel\.app$/, ".vercel.app");
}

function DeploymentCard({ d, project }: { d: Deployment; project: string }) {
  const t = deploymentTone(d.state);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(d.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the URL is still visible and selectable */
    }
  };
  return (
    <li className="rounded-xl border border-rule bg-panel px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text">{project}</p>
          <p className="text-xs text-faint">
            <span className="capitalize">{d.target ?? "preview"}</span> environment, created <Time iso={d.createdAt} />
          </p>
        </div>
        <StatusBadge tone={t.tone}>{t.label}</StatusBadge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
        <Fact label="Source">{d.preset ? `Example codebase: ${d.preset}` : <span className="text-faint">Not linked to a repository</span>}</Fact>
        <Fact label="Run">
          {d.runId ? (
            <Link href={`/runs/${d.runId}`} className="text-accent hover:underline">
              {d.runId.slice(-8)}
            </Link>
          ) : (
            NOT_RECORDED
          )}
        </Fact>
      </dl>
      <p className="mt-3 truncate rounded-md bg-ink px-2.5 py-1.5 font-mono text-xs text-muted" title={d.url}>
        {readableHost(d.url)}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={d.url} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">
          Open preview <ExternalIcon />
        </a>
        <button type="button" onClick={copy} className="btn-ghost text-sm" aria-live="polite">
          <LinkIcon /> {copied ? "Copied" : "Copy link"}
        </button>
        {d.inspectorUrl && (
          <a href={d.inspectorUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost text-sm">
            Inspect on Vercel <ExternalIcon />
          </a>
        )}
      </div>
    </li>
  );
}
