import type { FileDiff, PipelineEvent, ShipResult, VerificationReport, WorkstreamSubtask } from "@/lib/types";

export type StepStatus = "done" | "active" | "failed" | "pending";
export type StepKey = "triage" | "board" | "reproduce" | "fix" | "prove" | "publish";

export const STEPS: Array<{ key: StepKey; title: string; service: string; working: string }> = [
  { key: "triage", title: "Sort the request", service: "eve agent", working: "Reading the backlog and setting a priority" },
  { key: "board", title: "Add it to the task board", service: "Vercel Board", working: "Filing a task so every update is recorded" },
  { key: "reproduce", title: "Reproduce the problems", service: "Vercel Sandbox", working: "Running the checks against the original code" },
  { key: "fix", title: "Write the fix", service: "Factory Droids", working: "Two coding agents are working in parallel" },
  { key: "prove", title: "Prove the fix works", service: "Vercel Sandbox", working: "Running every check again on the fixed code" },
  { key: "publish", title: "Publish the result", service: "Vercel", working: "Deploying a preview of the fixed code" },
];

export type Triage = {
  title: string;
  priority: string;
  category: string;
  confidence: number;
  rationale: string;
  items: string[];
  subtasks: WorkstreamSubtask[];
  detail: string;
};
export type DroidNote = { droid: string; text: string };
export type Ship = ShipResult & { mode: string; detail: string };

export type StepView = {
  key: StepKey;
  title: string;
  service: string;
  working: string;
  status: StepStatus;
  /** "live" = the real hosted service ran this step; "local" = a local stand-in did. */
  mode?: "live" | "local";
  durationMs?: number;
  summary?: string;
};

export type RunView = {
  steps: StepView[];
  activeIndex: number;
  doneCount: number;
  finished: boolean;
  failed: boolean;
  failure?: string;
  elapsedMs: number;
  triage?: Triage;
  boardTask?: string;
  before?: VerificationReport;
  after?: VerificationReport;
  notes: DroidNote[];
  diffs: FileDiff[];
  ship?: Ship;
  workspace?: string;
};

const CATEGORY_LABEL: Record<string, string> = {
  "seo-links": "Links and SEO",
  accessibility: "Accessibility",
  "api-resilience": "API reliability",
  security: "Security",
  correctness: "Logic and data",
  chore: "General maintenance",
};
export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c;

const toMode = (m?: string): "live" | "local" | undefined => (m === "live" ? "live" : m ? "local" : undefined);

export function deriveRun(events: PipelineEvent[]): RunView {
  const find = (pred: (e: PipelineEvent) => boolean) => events.find(pred);
  const triageEv = find((e) => e.type === "triage.result");
  const boardEv = find((e) => e.type === "board.synced");
  const beforeEv = find((e) => e.type === "verification.result" && (e.data as VerificationReport).phase === "before");
  const noteEvs = events.filter((e) => e.type === "droid.output");
  const afterEvs = events.filter((e) => e.type === "verification.result" && (e.data as VerificationReport).phase === "after");
  const afterEv = afterEvs.at(-1);
  const proveEv = afterEvs.find((e) => (e.data as VerificationReport).passed);
  const diffEv = find((e) => e.type === "diff");
  const shipEv = find((e) => e.type === "shipped");
  const failEv = find((e) => e.type === "run.failed");
  const doneEv = find((e) => e.type === "run.completed");
  const loaded = find((e) => e.type === "log" && e.message.startsWith("Loaded "));

  const before = beforeEv?.data as VerificationReport | undefined;
  const after = afterEv?.data as VerificationReport | undefined;
  const triage = triageEv?.data as Triage | undefined;
  const diffs = (diffEv?.data as FileDiff[] | undefined) ?? [];
  const ship = shipEv?.data as Ship | undefined;
  const failingBefore = before ? before.checks.filter((c) => !c.pass).length : 0;
  const droidLog = find((e) => e.type === "log" && e.service === "factory-droid" && !!e.mode && e.message !== "Droids working in parallel…");

  const doneAt: Array<PipelineEvent | undefined> = [triageEv, boardEv, beforeEv, noteEvs[0], proveEv, shipEv];
  const summaries: Array<string | undefined> = [
    triage ? `${triage.priority} priority: ${categoryLabel(triage.category)}` : undefined,
    boardEv ? ((boardEv.data as { threadId?: string }).threadId ? "Task filed and claimed" : "Board unavailable, continued without it") : undefined,
    before ? (failingBefore ? `${failingBefore} of ${before.checks.length} checks fail on the original code` : `All ${before.checks.length} checks already pass`) : undefined,
    noteEvs.length ? (diffs.length || !diffEv ? `${diffs.length || "Patch"} file${diffs.length === 1 ? "" : "s"} changed` : "No changes needed") : undefined,
    proveEv && after ? `All ${after.checks.length} checks pass` : undefined,
    ship ? (ship.kind === "patch-bundle" ? "Patch ready to download" : "Preview is live") : undefined,
  ];
  const modes: Array<string | undefined> = [triageEv?.mode, boardEv?.mode, beforeEv?.mode, droidLog?.mode ?? noteEvs[0]?.mode, proveEv?.mode, shipEv?.mode];

  const failed = !!failEv;
  const finished = !!doneEv || failed;
  const firstOpen = doneAt.findIndex((e) => !e);
  let prevT = 0;
  const steps: StepView[] = STEPS.map((s, i) => {
    const ev = doneAt[i];
    let status: StepStatus = "pending";
    if (ev) status = "done";
    else if (i === firstOpen) status = failed ? "failed" : finished ? "pending" : "active";
    const durationMs = ev ? Math.max(0, ev.t - prevT) : undefined;
    if (ev) prevT = ev.t;
    return { ...s, status, mode: toMode(modes[i]), durationMs, summary: status === "failed" ? failEv?.message : summaries[i] };
  });

  return {
    steps,
    activeIndex: firstOpen,
    doneCount: doneAt.filter(Boolean).length,
    finished,
    failed,
    failure: failEv?.message,
    elapsedMs: events.at(-1)?.t ?? 0,
    triage,
    boardTask: (boardEv?.data as { threadId?: string } | undefined)?.threadId,
    before,
    after,
    notes: noteEvs.map((e) => e.data as DroidNote),
    diffs,
    ship,
    workspace: loaded?.message.replace(/^Loaded /, ""),
  };
}

export function formatDuration(ms: number) {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)} s`;
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}
