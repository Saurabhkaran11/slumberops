import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { FixtureFile, WorkstreamSubtask } from "./types";
import { errorMessage, envInt, withTimeout } from "./util";

/**
 * Factory Droid Workstream: two specialist Droids run in parallel on the backlog item.
 *
 *   diagnose-patch : edits the files in place until `node verify.mjs` passes
 *   verify-test    : independent read-only review of risks / missing checks
 *
 * Live paths (FACTORY_API_KEY required):
 *   - DROID_DAEMON_URL set -> a real Factory Workstream on that daemon (droid.unstable.workstreams)
 *   - otherwise            -> two parallel `run()` sessions from @factory/droid-sdk/node
 * Fallback: the scenario's deterministic patch (pre-authored, reviewed fix), so demos never stall.
 */

export type DroidEngine = "workstream-daemon" | "factory" | "deterministic";

export function droidEngine(): DroidEngine {
  if (!process.env.FACTORY_API_KEY) return "deterministic";
  return process.env.DROID_DAEMON_URL ? "workstream-daemon" : "factory";
}

export interface WorkstreamOutcome {
  files: FixtureFile[];
  mode: "live" | "fallback";
  engine: DroidEngine;
  notes: Array<{ droid: WorkstreamSubtask["droid"]; text: string }>;
  detail: string;
}

async function materialize(files: FixtureFile[], verifyScript: string, label: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), `slumberops-droid-${label}-`));
  for (const f of [...files, { path: "verify.mjs", content: verifyScript }]) {
    const target = join(dir, f.path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, f.content, "utf8");
  }
  return dir;
}

async function readBack(dir: string, files: FixtureFile[]): Promise<FixtureFile[]> {
  return Promise.all(files.map(async (f) => ({ path: f.path, content: await readFile(join(dir, f.path), "utf8").catch(() => f.content) })));
}

async function runSdkDroids(
  files: FixtureFile[],
  verifyScript: string,
  subtasks: WorkstreamSubtask[],
  signal: AbortSignal,
): Promise<Omit<WorkstreamOutcome, "mode" | "engine" | "detail">> {
  const { run, AutonomyLevel } = await import("@factory/droid-sdk/node");
  const patchTask = subtasks.find((s) => s.droid === "diagnose-patch")!;
  const reviewTask = subtasks.find((s) => s.droid === "verify-test")!;
  const patchDir = await materialize(files, verifyScript, "patch");
  const reviewDir = await materialize(files, verifyScript, "review");
  try {
    const [patch, review] = await Promise.all([
      run(patchTask.instructions, { cwd: patchDir, autonomyLevel: AutonomyLevel.Medium, abortSignal: signal } as Parameters<typeof run>[1]),
      run(`${reviewTask.instructions}\nDo not modify any files. Answer in at most 8 bullet points.`, {
        cwd: reviewDir,
        autonomyLevel: AutonomyLevel.Low,
        abortSignal: signal,
      } as Parameters<typeof run>[1]),
    ]);
    if (!patch.success) throw new Error(patch.error?.message ?? `diagnose-patch droid ended: ${patch.subtype}`);
    return {
      files: await readBack(patchDir, files),
      notes: [
        { droid: "diagnose-patch", text: patch.text.trim().slice(0, 1500) },
        { droid: "verify-test", text: review.success ? review.text.trim().slice(0, 1500) : `review incomplete: ${review.error?.message ?? review.subtype}` },
      ],
    };
  } finally {
    await Promise.all([patchDir, reviewDir].map((d) => rm(d, { recursive: true, force: true }).catch(() => undefined)));
  }
}

async function runDaemonWorkstream(
  files: FixtureFile[],
  verifyScript: string,
  subtasks: WorkstreamSubtask[],
  title: string,
  signal: AbortSignal,
): Promise<Omit<WorkstreamOutcome, "mode" | "engine" | "detail">> {
  const { connectToDaemon, AutonomyLevel, DroidMessageType } = await import("@factory/droid-sdk/node");
  const dir = await materialize(files, verifyScript, "workstream");
  const droid = await connectToDaemon({ url: process.env.DROID_DAEMON_URL!, auth: { apiKey: process.env.FACTORY_API_KEY! } });
  signal.addEventListener("abort", () => droid.disconnect());
  try {
    const orchestrator = await droid.unstable.workstreams.start({ cwd: dir, title: title.slice(0, 80), autonomyLevel: AutonomyLevel.High });
    const goal = [
      "Run these two workstream agents in parallel, then finish:",
      ...subtasks.map((s) => `## ${s.title}\n${s.instructions}`),
    ].join("\n\n");
    let text = "";
    for await (const msg of orchestrator.stream(goal)) {
      if (msg.type === DroidMessageType.Assistant) text += msg.text;
      else if (msg.type === DroidMessageType.Result && !msg.success) throw new Error(msg.error?.message ?? `workstream ended: ${msg.subtype}`);
    }
    return { files: await readBack(dir, files), notes: [{ droid: "diagnose-patch", text: text.trim().slice(0, 2000) }] };
  } finally {
    droid.disconnect();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function runWorkstream(args: {
  title: string;
  files: FixtureFile[];
  verifyScript: string;
  subtasks: WorkstreamSubtask[];
  deterministicPatch: FixtureFile[];
  allowRemote: boolean;
}): Promise<WorkstreamOutcome> {
  const engine = droidEngine();
  const deterministic = (reason: string): WorkstreamOutcome => {
    const byPath = new Map(args.files.map((f) => [f.path, f.content]));
    for (const f of args.deterministicPatch) byPath.set(f.path, f.content);
    return {
      files: [...byPath.entries()].map(([path, content]) => ({ path, content })),
      mode: "fallback",
      engine: "deterministic",
      notes: [
        {
          droid: "diagnose-patch",
          text: args.deterministicPatch.length
            ? `Applied reviewed patch to ${args.deterministicPatch.length} file(s): ${args.deterministicPatch.map((f) => f.path).join(", ")}`
            : "No auto-fixable issues found; advisory findings left for review",
        },
        { droid: "verify-test", text: "Regression suite queued for the sandbox: before/after run of verify.mjs" },
      ],
      detail: reason,
    };
  };

  if (engine === "deterministic") return deterministic("FACTORY_API_KEY not set: deterministic Droid patch");
  if (!args.allowRemote) return deterministic("fast-forward: deterministic Droid patch");

  try {
    const outcome = await withTimeout("factory droid workstream", envInt("DROID_TIMEOUT_MS", 90000), (signal) =>
      engine === "workstream-daemon"
        ? runDaemonWorkstream(args.files, args.verifyScript, args.subtasks, args.title, signal)
        : runSdkDroids(args.files, args.verifyScript, args.subtasks, signal),
    );
    const changed = outcome.files.some((f, i) => f.content !== args.files[i]?.content);
    if (!changed) return deterministic("Droid finished without changing files: deterministic Droid patch");
    return { ...outcome, mode: "live", engine, detail: engine === "workstream-daemon" ? "Factory Workstream on daemon" : "2 parallel Factory Droid sessions" };
  } catch (err) {
    return deterministic(`Factory Droid unavailable (${errorMessage(err)}): deterministic Droid patch`);
  }
}
