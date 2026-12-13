"use client";

import { useCallback, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { InfoIcon, StatusMark } from "./icons";

/* ── Status vocabulary ───────────────────────────────────────────────────────
   One small set of states used everywhere. Each pairs an icon, a word and a color. */
export type Tone = "done" | "failed" | "active" | "pending" | "warn";
const TONE_TEXT: Record<Tone, string> = { done: "text-pass", failed: "text-fail", active: "text-accent", pending: "text-muted", warn: "text-warn" };
const TONE_BORDER: Record<Tone, string> = {
  done: "border-pass/35",
  failed: "border-fail/35",
  active: "border-accent/40",
  pending: "border-rule",
  warn: "border-warn/40",
};

export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${TONE_TEXT[tone]} ${TONE_BORDER[tone]}`}>
      {tone === "warn" ? <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden /> : <StatusMark status={tone} size={12} />}
      {children}
    </span>
  );
}

/** Board task states → shared vocabulary. Board has no "needs review" state, so none is invented. */
export function taskTone(state: string): { tone: Tone; label: string } {
  if (state === "completed") return { tone: "done", label: "Completed" };
  if (state === "failed") return { tone: "failed", label: "Failed" };
  if (state === "canceled") return { tone: "failed", label: "Canceled" };
  if (state === "claimed") return { tone: "active", label: "Running" };
  return { tone: "pending", label: "Queued" };
}

export function PriorityTag({ priority }: { priority: string | null }) {
  if (!priority) return <span className="text-xs text-faint">None</span>;
  const cls = priority === "P0" ? "text-fail border-fail/35" : priority === "P1" ? "text-warn border-warn/35" : "text-muted border-rule";
  return <span className={`inline-block rounded border px-1.5 py-px text-xs font-medium tabular-nums ${cls}`}>{priority}</span>;
}

/* ── Layout primitives ─────────────────────────────────────────────────────── */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
        {description && <p className="mt-1 max-w-[68ch] text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className = "", bodyClassName = "" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={`rounded-xl border border-rule bg-panel ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3 sm:px-5">
          {title && <h2 className="text-sm font-semibold text-text">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function Metric({ label, value, hint, loading }: { label: string; value: ReactNode; hint?: string; loading?: boolean }) {
  return (
    <div className="rounded-xl border border-rule bg-panel px-4 py-4">
      <p className="text-sm text-muted">{label}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-text">{value}</p>}
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`skeleton block rounded-md bg-raise ${className}`} />;
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4 sm:p-5" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-4 w-4 rounded-full" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-sm font-medium text-text">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-[52ch] text-sm text-muted">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorNote({ title, detail, onRetry }: { title: string; detail?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-start justify-between gap-3 border-l-4 border-fail px-4 py-3">
      <div>
        <p className="text-sm font-medium text-text">{title}</p>
        {detail && <p className="mt-0.5 text-sm text-muted">{detail}</p>}
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary">
          Try again
        </button>
      )}
    </div>
  );
}

/** Notice for features the backend does not support yet: honest, never pretends. */
export function PlannedNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl border border-dashed border-rule px-4 py-3 text-sm text-muted">
      <InfoIcon className="mt-0.5 shrink-0 text-faint" />
      <div>{children}</div>
    </div>
  );
}

/** Accessible tooltip: shows on hover and keyboard focus, described by aria-describedby. */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <span className="group/tip relative inline-flex">
      <span aria-describedby={id} tabIndex={0} className="inline-flex rounded focus-visible:outline-2">
        {children}
      </span>
      <span
        role="tooltip"
        id={id}
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-max max-w-64 -translate-x-1/2 rounded-md border border-rule bg-raise px-2.5 py-1.5 text-xs text-text opacity-0 shadow-lg transition-opacity group-focus-within/tip:opacity-100 group-hover/tip:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

export function SegmentedFilter<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ id: T; label: string; count?: number }>; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg border border-rule bg-ink p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${value === o.id ? "bg-raise text-text" : "text-muted hover:text-text"}`}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 tabular-nums text-faint">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ── Formatting ────────────────────────────────────────────────────────────── */
export function relativeTime(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "Unknown";
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 45) return "Just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function absoluteTime(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
}

export function Time({ iso }: { iso: string | null | undefined }) {
  return (
    <time dateTime={iso ?? undefined} title={absoluteTime(iso)} className="tabular-nums">
      {relativeTime(iso)}
    </time>
  );
}

/* ── Data hook: tiny fetch-with-state, refetchable. ────────────────────────── */
export function useJson<T>(url: string | null, refreshMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const load = useCallback(async () => {
    if (!url) return;
    try {
      const res = await fetch(url, { cache: "no-store" });
      const body = (await res.json()) as T & { error?: string };
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setData(body);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount / url change
    void load();
    if (!refreshMs) return;
    const id = setInterval(load, refreshMs);
    return () => clearInterval(id);
  }, [load, refreshMs]);
  return { data, error, loading, reload: load };
}

export type BoardTask = {
  id: string;
  title: string;
  runId: string | null;
  priority: string | null;
  category: string | null;
  source: string | null;
  state: string;
  replies: number;
  last: string;
  createdAt: string | null;
  updatedAt: string | null;
};
export type BoardList = { mode: string; channel: string; tasks: BoardTask[]; error?: string };

export function sourceLabel(source: string | null) {
  if (!source) return "Not recorded";
  if (source.startsWith("example:")) return `Example: ${source.slice(8)}`;
  if (source === "text") return "Text request";
  return source;
}

const STATE_WORDS: Record<string, string> = {
  QUEUED: "Queued",
  TRIAGED: "Sorted",
  DROID_WORKING: "Agents working",
  SANDBOX_VERIFIED: "Verified in Vercel Sandbox",
  FALLBACK_VERIFIED: "Verified locally",
  SHIPPED: "Done",
  FAILED: "Failed",
  NOTE: "Run summary",
};
/** Older runs wrote every outcome as "Preview: <url>", even a GitHub repository. Name the URL for what it is. */
function describeOutcome(rest: string) {
  const m = rest.match(/^Preview:\s+(https?:\/\/\S+)/);
  if (!m) return rest;
  const url = m[1];
  if (/^https?:\/\/github\.com\//.test(url)) return `Patch ready, not deployed. Repository: ${url}`;
  if (/\/preview\//.test(url)) return `Built-in preview: ${url}`;
  return `Deployed preview: ${url}`;
}
/** Board updates start with a pipeline state token; show it as plain words. */
export function humanizeUpdate(text: string) {
  const m = text.match(/^([A-Z_]{4,})\s+([\s\S]*)$/);
  if (!m || !STATE_WORDS[m[1]]) return text;
  if (m[1] === "SHIPPED") return describeOutcome(m[2]);
  if (m[1] === "NOTE") return m[2];
  return `${STATE_WORDS[m[1]]}: ${m[2]}`;
}
