import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import type { CheckResult, FixtureFile, VerificationReport } from "./types";
import { errorMessage, envInt, withTimeout } from "./util";

/**
 * Verification runs the scenario's own check script against a file set.
 *
 * Live:     a Vercel Sandbox (Firecracker microVM), network deny-all, one VM per run,
 *           reused for the "before" and "after" passes, stopped at the end.
 * Fallback: an isolated child process in a throwaway temp dir with a hard kill timeout.
 * Both execute the same real code; the report records which one ran.
 */

export function sandboxConfigured(): boolean {
  if (process.env.SANDBOX_MODE === "off") return false;
  const tokenTrio = !!(process.env.VERCEL_TOKEN && process.env.VERCEL_TEAM_ID && process.env.VERCEL_PROJECT_ID);
  return process.env.VERCEL === "1" || !!process.env.VERCEL_OIDC_TOKEN || tokenTrio;
}

function parseResult(stdout: string): { passed: boolean; checks: CheckResult[] } {
  const line = stdout.split("\n").reverse().find((l) => l.startsWith("__RESULT__"));
  if (!line) return { passed: false, checks: [{ name: "Verification script output", pass: false, detail: "no __RESULT__ line" }] };
  try {
    return JSON.parse(line.slice("__RESULT__".length)) as { passed: boolean; checks: CheckResult[] };
  } catch (err) {
    return { passed: false, checks: [{ name: "Verification script output", pass: false, detail: errorMessage(err) }] };
  }
}

const tail = (s: string) => s.split("\n").filter((l) => !l.startsWith("__RESULT__")).slice(-12).join("\n");

export interface Verifier {
  readonly runtime: VerificationReport["runtime"];
  readonly detail: string;
  verify(files: FixtureFile[], verifyScript: string, phase: "before" | "after"): Promise<VerificationReport>;
  close(): Promise<void>;
}

class LocalVerifier implements Verifier {
  readonly runtime = "local-isolated-process" as const;
  private dirs: string[] = [];
  constructor(readonly detail: string) {}

  async verify(files: FixtureFile[], verifyScript: string, phase: "before" | "after"): Promise<VerificationReport> {
    const started = Date.now();
    const dir = await mkdtemp(join(tmpdir(), `slumberops-${phase}-`));
    this.dirs.push(dir);
    for (const f of [...files, { path: "verify.mjs", content: verifyScript }]) {
      const target = join(dir, f.path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, f.content, "utf8");
    }
    const timeoutMs = envInt("VERIFY_TIMEOUT_MS", 0);
    const { code, stdout } = await new Promise<{ code: number; stdout: string }>((resolve) => {
      const child = spawn(process.execPath, ["verify.mjs"], {
        cwd: dir,
        env: { PATH: process.env.PATH ?? "", NODE_ENV: "test" },
        stdio: ["ignore", "pipe", "pipe"],
      });
      let out = "";
      child.stdout.on("data", (d: Buffer) => (out += d.toString()));
      child.stderr.on("data", (d: Buffer) => (out += d.toString()));
      const killer = timeoutMs > 0 ? setTimeout(() => child.kill("SIGKILL"), timeoutMs) : undefined;
      child.on("close", (c) => {
        clearTimeout(killer);
        resolve({ code: c ?? 137, stdout: out });
      });
      child.on("error", (err) => {
        clearTimeout(killer);
        resolve({ code: 1, stdout: `${out}\n${errorMessage(err)}` });
      });
    });
    const parsed = parseResult(stdout);
    return { phase, ...parsed, exitCode: code, durationMs: Date.now() - started, runtime: this.runtime, stdoutTail: tail(stdout) };
  }

  async close(): Promise<void> {
    await Promise.all(this.dirs.map((d) => rm(d, { recursive: true, force: true }).catch(() => undefined)));
  }
}

class VercelSandboxVerifier implements Verifier {
  readonly runtime = "vercel-sandbox" as const;
  constructor(
    private readonly sandbox: Sandbox,
    readonly detail: string,
  ) {}

  async verify(files: FixtureFile[], verifyScript: string, phase: "before" | "after"): Promise<VerificationReport> {
    const started = Date.now();
    const root = `/tmp/slumberops/${phase}`;
    const all = [...files, { path: "verify.mjs", content: verifyScript }];
    const dirs = [...new Set(all.map((f) => dirname(`${root}/${f.path}`)))];
    const stepMs = envInt("VERIFY_TIMEOUT_MS", 0);
    await this.sandbox.runCommand("mkdir", ["-p", ...dirs], stepMs > 0 ? { timeoutMs: stepMs } : {});
    await this.sandbox.writeFiles(all.map((f) => ({ path: `${root}/${f.path}`, content: f.content })));
    const result = await this.sandbox.runCommand({ cmd: "node", args: ["verify.mjs"], cwd: root, ...(stepMs > 0 ? { timeoutMs: stepMs } : {}) } as Parameters<Sandbox["runCommand"]>[0] & { timeoutMs: number });
    const stdout = (await result.stdout()) + (await result.stderr());
    const parsed = parseResult(stdout);
    return { phase, ...parsed, exitCode: result.exitCode ?? 1, durationMs: Date.now() - started, runtime: this.runtime, stdoutTail: tail(stdout) };
  }

  async close(): Promise<void> {
    await this.sandbox.stop().catch(() => undefined);
  }
}

/** Open a verifier: a Vercel Sandbox when configured and allowed, else the local isolated runner. */
export async function openVerifier(allowRemote: boolean, runId: string): Promise<{ verifier: Verifier; mode: "live" | "fallback"; note?: string }> {
  if (!allowRemote) return { verifier: new LocalVerifier("fast-forward: local isolated process"), mode: "fallback" };
  if (!sandboxConfigured()) {
    return { verifier: new LocalVerifier("Vercel Sandbox credentials not found: local isolated process"), mode: "fallback" };
  }
  try {
    const sandbox = await withTimeout("sandbox create", envInt("SANDBOX_CREATE_TIMEOUT_MS", 0), async (signal) => {
      const { Sandbox } = await import("@vercel/sandbox");
      const tokenTrio =
        process.env.VERCEL_TOKEN && process.env.VERCEL_TEAM_ID && process.env.VERCEL_PROJECT_ID
          ? { token: process.env.VERCEL_TOKEN, teamId: process.env.VERCEL_TEAM_ID, projectId: process.env.VERCEL_PROJECT_ID }
          : {};
      return Sandbox.create({
        ...tokenTrio,
        // VM lifetime matches the longest a run can take (the function max duration).
        timeout: 800 * 1000,
        persistent: false,
        networkPolicy: "deny-all",
        tags: { app: "slumberops", run: runId.slice(0, 60) },
        signal,
      });
    });
    return { verifier: new VercelSandboxVerifier(sandbox, `Vercel Sandbox ${sandbox.name} (network deny-all)`), mode: "live" };
  } catch (err) {
    return {
      verifier: new LocalVerifier("Vercel Sandbox unavailable: local isolated process"),
      mode: "fallback",
      note: `Vercel Sandbox unavailable (${errorMessage(err)}); verifying in a local isolated process`,
    };
  }
}
