import { BoardRun } from "./board";
import { diffFileSets } from "./diff";
import { runWorkstream } from "./droid";
import { triageWithEve } from "./eve";
import { applyPatch, getPreset, PRESETS } from "./presets";
import { fetchRepo, repoVerifyScript, scanAndFix } from "./repo";
import { openVerifier, type Verifier } from "./sandbox";
import { shipPreview } from "./ship";
import type {
  BacklogTask,
  ExecutionMode,
  FixtureFile,
  PipelineEvent,
  PipelineState,
  PresetScenario,
  ShipResult,
  SleighRequest,
  TaskCategory,
  VerificationReport,
} from "./types";
import { envInt, errorMessage, newRunId, sleep } from "./util";

/** Legal transitions. Re-entering the current state is a no-op (idempotent). */
const TRANSITIONS: Record<PipelineState, PipelineState[]> = {
  QUEUED: ["TRIAGED", "FAILED"],
  TRIAGED: ["DROID_WORKING", "FAILED"],
  DROID_WORKING: ["SANDBOX_VERIFIED", "FALLBACK_VERIFIED", "FAILED"],
  SANDBOX_VERIFIED: ["SHIPPED", "FAILED"],
  FALLBACK_VERIFIED: ["SHIPPED", "FAILED"],
  SHIPPED: [],
  FAILED: [],
};

export function canTransition(from: PipelineState, to: PipelineState): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

/** Recent runs kept per warm instance so clients can poll (`GET /api/sleigh?runId=`) if streaming drops. */
const globalRuns = globalThis as unknown as { __slumberRuns?: Map<string, PipelineEvent[]> };
export const runStore = (globalRuns.__slumberRuns ??= new Map<string, PipelineEvent[]>());
function remember(e: PipelineEvent) {
  const list = runStore.get(e.runId) ?? [];
  list.push(e);
  runStore.set(e.runId, list);
  if (runStore.size > 50) runStore.delete(runStore.keys().next().value as string);
}

const CATEGORY_TO_PRESET: Record<TaskCategory, string> = {
  "seo-links": "broken-links",
  accessibility: "accessibility",
  "api-resilience": "api-resilience",
  security: "security-hardening",
  correctness: "checkout-totals",
  chore: "broken-links",
};

interface Workspace {
  label: string;
  files: FixtureFile[];
  verifyScript: string;
  deterministicPatch: FixtureFile[];
  previewPresetId: string | null;
  webRoot: string | null;
  repo?: { owner: string; repo: string; url: string; branch?: string };
}

function presetWorkspace(p: PresetScenario): Workspace {
  return {
    label: `sample codebase "${p.title}"`,
    files: p.files,
    verifyScript: p.verifyScript,
    deterministicPatch: p.patchedFiles,
    previewPresetId: p.id,
    webRoot: p.previewEntry ? p.previewEntry.slice(0, p.previewEntry.lastIndexOf("/")) : null,
  };
}

export async function runPipeline(
  req: SleighRequest & { origin: string; originThreadId?: string },
  sink: (e: PipelineEvent) => void,
): Promise<{ runId: string; ok: boolean }> {
  const runId = newRunId();
  const t0 = Date.now();
  const allowRemote = !req.fastForward;
  const paceMs = req.fastForward ? 0 : envInt("PACE_MS", 1200);
  let seq = 0;
  let state: PipelineState = "QUEUED";
  const modes: Record<string, ExecutionMode> = {};

  const emit = (e: Omit<PipelineEvent, "seq" | "runId" | "at" | "t">) => {
    const full: PipelineEvent = { seq: seq++, runId, at: new Date().toISOString(), t: Date.now() - t0, ...e };
    remember(full);
    sink(full);
  };
  const log = (message: string, service?: PipelineEvent["service"], mode?: ExecutionMode, data?: unknown) =>
    emit({ type: "log", message, service, mode, data });
  const board = new BoardRun(runId, (m, mode) => log(m, "board", mode), req.originThreadId);
  const pace = () => (paceMs ? sleep(paceMs) : Promise.resolve());

  const transition = async (next: PipelineState, message: string, mode?: ExecutionMode, service?: PipelineEvent["service"]) => {
    if (!canTransition(state, next)) throw new Error(`illegal transition ${state} -> ${next}`);
    if (state === next) return;
    state = next;
    emit({ type: "state.changed", state: next, message, mode, service });
    await board.update(next, message, next.toLowerCase());
  };

  let verifier: Verifier | undefined;
  try {
    // ── QUEUED ──────────────────────────────────────────────────────────────
    const preset = req.presetId ? getPreset(req.presetId) : undefined;
    if (req.presetId && !preset) throw new Error(`Unknown preset "${req.presetId}"`);
    const backlogText = preset ? preset.backlogItems.join("\n") : (req.tasks ?? "").trim();
    const repoUrl = preset ? undefined : req.repoUrl?.trim() || undefined;
    if (!backlogText && !repoUrl) throw new Error("Give a preset, a GitHub repo URL, or at least one backlog task");

    emit({
      type: "run.started",
      state: "QUEUED",
      message: preset ? `${preset.emoji} ${preset.title}: ${preset.backlogItems.length} backlog items received` : "Custom backlog received",
      data: { presetId: preset?.id ?? null, repoUrl: repoUrl ?? null, fastForward: !!req.fastForward },
    });
    emit({ type: "state.changed", state: "QUEUED", message: "Backlog received", service: "slumberops" });

    // Start the sandbox VM now: it boots while eve triages and Board records.
    const verifierPromise = openVerifier(allowRemote, runId);

    // ── TRIAGED (eve) ───────────────────────────────────────────────────────
    log("eve agent triaging backlog…", "eve");
    const eve = await triageWithEve({ text: backlogText || `Sweep ${repoUrl}`, repoUrl }, allowRemote);
    modes.eve = eve.mode;
    const tri = eve.result;
    const category = preset?.category ?? tri.category;
    const priority = preset?.priority ?? tri.priority;
    emit({
      type: "triage.result",
      service: "eve",
      mode: eve.mode,
      message: `${tri.title}: ${priority}, ${category}, confidence ${tri.confidence}`,
      data: { ...tri, category, priority, detail: eve.detail },
    });
    await pace();

    const task: BacklogTask = {
      id: `${runId}-task`,
      runId,
      title: preset ? preset.title : tri.title,
      description: (tri.items.length ? tri.items : [backlogText || `Sweep ${repoUrl}`]).map((i) => `- ${i}`).join("\n"),
      category,
      priority,
      source: preset ? { kind: "preset", presetId: preset.id } : { kind: "custom", repoUrl },
      subtasks: tri.subtasks,
      state: "QUEUED",
      createdAt: new Date(t0).toISOString(),
    };

    // ── Vercel Board: durable task + audit thread ───────────────────────────
    const threadId = await board.enqueue(task);
    task.boardThreadId = threadId;
    modes.board = board.currentMode === "vercel" ? "live" : "fallback";
    emit({
      type: "board.synced",
      service: "board",
      mode: modes.board,
      message: threadId
        ? `Task #${threadId} claimed in #${process.env.BOARD_CHANNEL || "backlog"} (${board.currentMode === "vercel" ? "Vercel Board" : "in-process board"})`
        : "Board unavailable: continuing without audit thread",
      data: { threadId, mode: board.currentMode },
    });
    await board.update("QUEUED", "Backlog received", "queued");
    await transition("TRIAGED", `eve: ${priority} ${category} — ${tri.rationale}`, eve.mode, "eve");
    await pace();

    // ── Workspace ───────────────────────────────────────────────────────────
    let ws: Workspace;
    if (preset) {
      ws = presetWorkspace(preset);
    } else if (repoUrl) {
      try {
        log(`Fetching ${repoUrl} from GitHub…`, "slumberops");
        const snap = await fetchRepo(repoUrl);
        if (!snap.files.length) throw new Error("no scannable files (html/jsx/tsx/md/js/ts) found");
        const prefixed = snap.files.map((f) => ({ path: `repo/${f.path}`, content: f.content }));
        const { fixed } = scanAndFix(snap.files, snap.allPaths);
        ws = {
          label: `${snap.owner}/${snap.repo}@${snap.branch} (${snap.files.length} files)`,
          files: prefixed,
          verifyScript: repoVerifyScript(snap.allPaths),
          deterministicPatch: fixed.map((f) => ({ path: `repo/${f.path}`, content: f.content })),
          previewPresetId: null,
          webRoot: null,
          repo: { owner: snap.owner, repo: snap.repo, url: repoUrl, branch: snap.branch },
        };
        log(`Loaded ${ws.label}`, "slumberops", "live");
      } catch (err) {
        // Never report a "fix" for someone's repo using a different codebase: stop with the reason.
        throw new Error(`Could not load ${repoUrl}: ${errorMessage(err)}. Check that the repository exists and is public.`);
      }
    } else {
      const p = getPreset(CATEGORY_TO_PRESET[category]) ?? PRESETS[0];
      ws = presetWorkspace(p);
      log(`No repo given: routing to the ${p.title} sample codebase`, "slumberops", "fallback");
    }

    // ── DROID_WORKING: reproduce, then Factory Droid workstream ─────────────
    await transition("DROID_WORKING", `Factory Workstream: ${tri.subtasks.map((s) => s.title).join(" ∥ ")} on ${ws.label}`, undefined, "factory-droid");
    const opened = await verifierPromise;
    verifier = opened.verifier;
    modes.sandbox = opened.mode;
    if (opened.note) log(opened.note, "vercel-sandbox", "fallback");
    log(`Verifier ready: ${verifier.detail}`, "vercel-sandbox", opened.mode);

    const before = await verifier.verify(ws.files, ws.verifyScript, "before");
    emitVerification(emit, before, opened.mode);
    await pace();

    log("Droids working in parallel…", "factory-droid");
    const work = await runWorkstream({
      title: task.title,
      files: ws.files,
      verifyScript: ws.verifyScript,
      subtasks: tri.subtasks,
      deterministicPatch: ws.deterministicPatch,
      allowRemote,
    });
    modes.droid = work.mode;
    for (const note of work.notes) {
      emit({ type: "droid.output", service: "factory-droid", mode: work.mode, message: `${note.droid}: ${note.text.split("\n")[0].slice(0, 160)}`, data: note });
    }
    log(work.detail, "factory-droid", work.mode);

    // ── Verify the patch (bounded retry: a failed live patch falls back once) ─
    let patched = work.files;
    let after = await verifier.verify(patched, ws.verifyScript, "after");
    if (!after.passed && work.mode === "live") {
      emitVerification(emit, after, opened.mode);
      log("Live Droid patch failed verification; retrying once with the reviewed deterministic patch", "factory-droid", "fallback");
      patched = applyPatch(ws.files, ws.deterministicPatch);
      modes.droid = "fallback";
      after = await verifier.verify(patched, ws.verifyScript, "after");
    }
    emitVerification(emit, after, opened.mode);
    if (!after.passed) throw new Error(`Verification failed: ${after.checks.filter((c) => !c.pass).map((c) => c.name).join(", ")}`);

    const diffs = diffFileSets(ws.files, patched);
    emit({
      type: "diff",
      service: "factory-droid",
      message: `${diffs.length} file(s) changed, +${diffs.reduce((n, d) => n + d.additions, 0)} −${diffs.reduce((n, d) => n + d.deletions, 0)}`,
      data: diffs,
    });
    const verifiedState: PipelineState = opened.mode === "live" ? "SANDBOX_VERIFIED" : "FALLBACK_VERIFIED";
    await transition(
      verifiedState,
      `${after.checks.length}/${after.checks.length} checks pass in ${after.runtime === "vercel-sandbox" ? "Vercel Sandbox" : "local isolated process"} (before: ${before.checks.filter((c) => !c.pass).length} failing)`,
      opened.mode,
      "vercel-sandbox",
    );
    await pace();

    // ── SHIPPED ─────────────────────────────────────────────────────────────
    let ship: ShipResult & { mode: ExecutionMode; detail: string };
    if (ws.repo) {
      ship = {
        previewUrl: ws.repo.url,
        kind: "patch-bundle",
        mode: "live",
        detail: `Verified patch bundle for ${ws.repo.owner}/${ws.repo.repo} (${diffs.length} files)`,
      };
    } else {
      ship = await shipPreview({
        origin: req.origin,
        presetId: ws.previewPresetId!,
        webRoot: ws.webRoot,
        files: patched,
        allowRemote,
        runId,
      });
    }
    modes.deploy = ship.mode;
    emit({ type: "shipped", service: "vercel-deploy", mode: ship.mode, message: ship.detail, data: ship });
    // Machine-readable run summary on the Board so the dashboard can show verification, files and
    // provider usage for runs it did not stream. Posted before SHIPPED so the last update stays the outcome.
    const plus = diffs.reduce((n, d) => n + d.additions, 0);
    const minus = diffs.reduce((n, d) => n + d.deletions, 0);
    await board.update(
      "NOTE",
      [
        `Run summary: eve=${modes.eve ?? "unknown"}`,
        `droid=${modes.droid ?? "unknown"}`,
        `sandbox=${after.runtime === "vercel-sandbox" ? "vercel" : "local"}`,
        `checks=${after.checks.length}/${after.checks.length}`,
        `before=${before.checks.filter((c) => !c.pass).length}`,
        `outcome=${ship.kind}`,
        `files=${diffs.length}`,
        `lines=+${plus}/-${minus}`,
        ...(ws.repo ? [`repo=${ws.repo.owner}/${ws.repo.repo}`, `branch=${ws.repo.branch ?? "unknown"}`] : []),
      ].join("; "),
      "summary",
    );
    // Say exactly what was produced: a repo URL is never a preview, and only a real Vercel deployment is "deployed".
    const outcome =
      ship.kind === "patch-bundle"
        ? `Patch ready for ${ws.repo!.owner}/${ws.repo!.repo} (${diffs.length} files, not deployed). Repository: ${ship.previewUrl}`
        : ship.kind === "vercel-deployment"
          ? `Deployed preview: ${ship.previewUrl}`
          : `Built-in preview: ${ship.previewUrl}`;
    await transition("SHIPPED", outcome, ship.mode, "vercel-deploy");
    await board.finish(true, `${outcome} — ${after.checks.length} checks green`);

    emit({
      type: "run.completed",
      state: "SHIPPED",
      message: `Done in ${((Date.now() - t0) / 1000).toFixed(1)}s. Sleep soundly. 🌙`,
      data: { durationMs: Date.now() - t0, modes, previewUrl: ship.previewUrl, boardThreadId: threadId ?? null },
    });
    return { runId, ok: true };
  } catch (err) {
    const message = errorMessage(err);
    const current = state as PipelineState;
    if (current !== "FAILED" && canTransition(current, "FAILED")) {
      state = "FAILED";
      emit({ type: "state.changed", state: "FAILED", message });
      await board.update("FAILED", message, "failed");
    }
    await board.finish(false, message);
    emit({ type: "run.failed", state: "FAILED", message, data: { durationMs: Date.now() - t0, modes } });
    return { runId, ok: false };
  } finally {
    await verifier?.close();
  }
}

function emitVerification(emit: (e: Omit<PipelineEvent, "seq" | "runId" | "at" | "t">) => void, report: VerificationReport, mode: ExecutionMode) {
  const failing = report.checks.filter((c) => !c.pass).length;
  emit({
    type: "verification.result",
    service: "vercel-sandbox",
    mode,
    message:
      report.phase === "before"
        ? `Reproduced: ${failing}/${report.checks.length} checks failing on the original code`
        : report.passed
          ? `All ${report.checks.length} checks pass on the patch (${report.durationMs}ms)`
          : `${failing}/${report.checks.length} checks still failing on the patch`,
    data: report,
  });
}

/** Entry point for the Board watcher: a person posted a backlog thread on the board. */
export async function runFromBoardThread(threadId: string, text: string): Promise<void> {
  const origin =
    process.env.PUBLIC_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  const repoUrl = text.match(/https?:\/\/github\.com\/[\w.-]+\/[\w.-]+/)?.[0];
  await runPipeline({ tasks: text, repoUrl, origin, originThreadId: threadId }, () => undefined);
}
