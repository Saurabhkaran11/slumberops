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

export type DroidEngine = "workstream-daemon" | "factory-sandbox" | "factory" | "deterministic";

/**
 * On Vercel Functions the droid binary (~390 MB) cannot be installed, so Droid runs inside
 * a Vercel Sandbox microVM instead (installed from npm `@factory/cli`). Locally it runs in-process.
 */
export function droidEngine(): DroidEngine {
  if (!process.env.FACTORY_API_KEY) return "deterministic";
  if (process.env.DROID_DAEMON_URL) return "workstream-daemon";
  if (process.env.DROID_IN_SANDBOX === "0") return "factory";
  if (process.env.VERCEL === "1" || process.env.DROID_IN_SANDBOX === "1") return "factory-sandbox";
  return "factory";
}

const DROID_CLI_VERSION = process.env.DROID_CLI_VERSION || "1.33.0";

/** Two parallel `droid exec` runs inside one Vercel Sandbox VM (network open for npm + Factory API). */
async function runSandboxDroids(
  files: FixtureFile[],
  verifyScript: string,
  subtasks: WorkstreamSubtask[],
  signal: AbortSignal,
): Promise<Omit<WorkstreamOutcome, "mode" | "engine" | "detail">> {
  const { Sandbox } = await import("@vercel/sandbox");
  const tokenTrio =
    process.env.VERCEL_TOKEN && process.env.VERCEL_TEAM_ID && process.env.VERCEL_PROJECT_ID
      ? { token: process.env.VERCEL_TOKEN, teamId: process.env.VERCEL_TEAM_ID, projectId: process.env.VERCEL_PROJECT_ID }
      : {};
  const sandbox = await Sandbox.create({
    ...tokenTrio,
    timeout: 10 * 60 * 1000,
    persistent: false,
    resources: { vcpus: 2 },
    tags: { app: "slumberops", role: "droid" },
    signal,
  });
  const tail = (s: string) => s.trim().split("\n").slice(-6).join(" | ").slice(0, 400);
  try {
    const prefix = "/tmp/droidcli";
    const install = await sandbox.runCommand({
      cmd: "bash",
      args: ["-lc", `command -v droid >/dev/null 2>&1 && ln -sf "$(command -v droid)" /tmp/droid || (npm install -g --prefix ${prefix} @factory/cli@${DROID_CLI_VERSION} --no-audit --no-fund --loglevel=error && ln -sf ${prefix}/bin/droid /tmp/droid)`],
      signal,
    });
    if (install.exitCode !== 0) throw new Error(`droid install failed: ${tail((await install.stdout()) + (await install.stderr()))}`);

    const all = [...files, { path: "verify.mjs", content: verifyScript }];
    const roots = { patch: "/tmp/ws/patch", review: "/tmp/ws/review" };
    const dirs = new Set<string>();
    for (const root of Object.values(roots)) for (const f of all) dirs.add(dirname(`${root}/${f.path}`));
    await sandbox.runCommand("mkdir", ["-p", ...dirs]);
    await sandbox.writeFiles(Object.values(roots).flatMap((root) => all.map((f) => ({ path: `${root}/${f.path}`, content: f.content }))));

    const patchTask = subtasks.find((s) => s.droid === "diagnose-patch")!;
    const reviewTask = subtasks.find((s) => s.droid === "verify-test")!;
    const exec = (cwd: string, prompt: string, auto: "low" | "medium" | "high") =>
      sandbox.runCommand({
        cmd: "bash",
        args: ["-lc", `/tmp/droid exec --auto ${auto} "$SLUMBER_PROMPT"`],
        cwd,
        env: { FACTORY_API_KEY: process.env.FACTORY_API_KEY!, SLUMBER_PROMPT: prompt, CI: "1" },
        signal,
      });
    const [patch, review] = await Promise.all([
      exec(roots.patch, patchTask.instructions, "medium"),
      exec(roots.review, `${reviewTask.instructions}\nDo not modify any files. Answer in at most 8 short bullet points.`, "low"),
    ]);
    const patchOut = (await patch.stdout()).trim();
    if (patch.exitCode !== 0) throw new Error(`droid exec exited ${patch.exitCode}: ${tail(patchOut + (await patch.stderr()))}`);
    const reviewOut = (await review.stdout()).trim();

    const dump = await sandbox.runCommand({
      cmd: "node",
      args: ["-e", "const fs=require('fs');console.log(JSON.stringify(JSON.parse(process.argv[1]).map(p=>{try{return fs.readFileSync(p,'utf8')}catch{return null}})))", JSON.stringify(files.map((f) => `${roots.patch}/${f.path}`))],
      signal,
    });
    const contents = JSON.parse((await dump.stdout()).trim()) as Array<string | null>;
    return {
      files: files.map((f, i) => ({ path: f.path, content: contents[i] ?? f.content })),
      notes: [
        { droid: "diagnose-patch", text: (patchOut || "patch applied").slice(0, 1500) },
        { droid: "verify-test", text: review.exitCode === 0 ? (reviewOut || "review complete").slice(0, 1500) : `review incomplete (exit ${review.exitCode})` },
      ],
    };
  } finally {
    await sandbox.stop().catch(() => undefined);
  }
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
      run(`${reviewTask.instructions}\nDo not modify any files. Answer in at most 8 short bullet points.`, {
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
    const timeoutMs = engine === "factory-sandbox" ? envInt("DROID_SANDBOX_TIMEOUT_MS", 200000) : envInt("DROID_TIMEOUT_MS", 90000);
    const outcome = await withTimeout("factory droid workstream", timeoutMs, (signal) =>
      engine === "workstream-daemon"
        ? runDaemonWorkstream(args.files, args.verifyScript, args.subtasks, args.title, signal)
        : engine === "factory-sandbox"
          ? runSandboxDroids(args.files, args.verifyScript, args.subtasks, signal)
          : runSdkDroids(args.files, args.verifyScript, args.subtasks, signal),
    );
    const changed = outcome.files.some((f, i) => f.content !== args.files[i]?.content);
    if (!changed) return deterministic("Droid finished without changing files: deterministic Droid patch");
    return { ...outcome, mode: "live", engine, detail:
        engine === "workstream-daemon"
          ? "Factory Workstream on daemon"
          : engine === "factory-sandbox"
            ? "2 parallel Factory Droids (droid exec) in a Vercel Sandbox"
            : "2 parallel Factory Droid sessions",
    };
  } catch (err) {
    return deterministic(`Factory Droid unavailable (${errorMessage(err)}): deterministic Droid patch`);
  }
}
