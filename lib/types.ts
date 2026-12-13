/**
 * SlumberOps domain model.
 *
 * A backlog item moves through an idempotent state machine:
 *   QUEUED -> TRIAGED -> DROID_WORKING -> (SANDBOX_VERIFIED | FALLBACK_VERIFIED) -> SHIPPED
 * FAILED is terminal and reachable from any non-terminal state.
 */

export const PIPELINE_STATES = [
  "QUEUED",
  "TRIAGED",
  "DROID_WORKING",
  "SANDBOX_VERIFIED",
  "FALLBACK_VERIFIED",
  "SHIPPED",
  "FAILED",
] as const;

export type PipelineState = (typeof PIPELINE_STATES)[number];

export type TaskCategory = "seo-links" | "accessibility" | "api-resilience" | "security" | "correctness" | "chore";
export type TaskPriority = "P0" | "P1" | "P2";

/** Where a step actually ran. "live" = sponsor service, "fallback" = local, still real code. */
export type ExecutionMode = "live" | "fallback";

export interface WorkstreamSubtask {
  id: string;
  droid: "diagnose-patch" | "verify-test";
  title: string;
  instructions: string;
}

export interface BacklogTask {
  id: string;
  runId: string;
  title: string;
  description: string;
  category: TaskCategory;
  priority: TaskPriority;
  source: { kind: "preset"; presetId: string } | { kind: "custom"; repoUrl?: string };
  subtasks: WorkstreamSubtask[];
  state: PipelineState;
  boardThreadId?: string;
  createdAt: string;
}

export interface CheckResult {
  name: string;
  pass: boolean;
  detail: string;
}

export interface VerificationReport {
  phase: "before" | "after";
  passed: boolean;
  checks: CheckResult[];
  exitCode: number;
  durationMs: number;
  runtime: "vercel-sandbox" | "local-isolated-process";
  stdoutTail: string;
}

export interface FileDiff {
  path: string;
  diff: string;
  additions: number;
  deletions: number;
}

export interface ShipResult {
  previewUrl: string;
  kind: "vercel-deployment" | "slumberops-preview" | "patch-bundle";
  deploymentId?: string;
}

export type PipelineEventType =
  | "run.started"
  | "state.changed"
  | "log"
  | "triage.result"
  | "board.synced"
  | "droid.output"
  | "verification.result"
  | "diff"
  | "shipped"
  | "run.completed"
  | "run.failed";

export interface PipelineEvent {
  seq: number;
  runId: string;
  type: PipelineEventType;
  at: string;
  /** ms since run start */
  t: number;
  state?: PipelineState;
  mode?: ExecutionMode;
  service?: "eve" | "board" | "factory-droid" | "vercel-sandbox" | "vercel-deploy" | "slumberops";
  message: string;
  data?: unknown;
}

export interface FixtureFile {
  path: string;
  content: string;
}

export interface PresetScenario {
  id: string;
  title: string;
  emoji: string;
  tagline: string;
  category: TaskCategory;
  priority: TaskPriority;
  /** Plain-English backlog items as a PM would file them. */
  backlogItems: string[];
  /** The neglected codebase, bugs included. */
  files: FixtureFile[];
  /** Deterministic patch: full replacement content for changed files. */
  patchedFiles: FixtureFile[];
  /** Node ESM script run inside the sandbox. Prints `__RESULT__{json}`; exit 0 = all checks pass. */
  verifyScript: string;
  /** Path (within files) to open as the preview entry point, or null for non-web fixtures. */
  previewEntry: string | null;
}

export interface SleighRequest {
  presetId?: string;
  repoUrl?: string;
  tasks?: string;
  /** Fast-forward: skip remote services and run everything locally with no pacing. */
  fastForward?: boolean;
}

export interface IntegrationStatus {
  board: { mode: "vercel" | "local-memory"; detail: string };
  sandbox: { mode: "vercel" | "local"; detail: string };
  droid: { mode: "factory" | "factory-sandbox" | "workstream-daemon" | "deterministic"; detail: string };
  eve: { mode: "remote" | "in-process"; detail: string };
  deploy: { mode: "vercel-api" | "built-in-preview"; detail: string };
}
