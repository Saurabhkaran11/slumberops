import { runPipeline } from "@/lib/pipeline";
import { PRESETS } from "@/lib/presets";
import type { PipelineEvent } from "@/lib/types";

/**
 * Autopilot sweep, invoked by Vercel Cron (see vercel.json) every night.
 * Sweeps AUTOPILOT_REPO_URL (+ AUTOPILOT_TASKS) if configured, otherwise runs every preset
 * as a canary that proves the factory still works end to end. Results land on the Board.
 */
export const maxDuration = 800; // Pro maximum; run steps have no timeouts of their own

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const origin = new URL(request.url).origin;
  const jobs = process.env.AUTOPILOT_REPO_URL
    ? [{ repoUrl: process.env.AUTOPILOT_REPO_URL, tasks: process.env.AUTOPILOT_TASKS ?? "Nightly backlog sweep" }]
    : PRESETS.map((p) => ({ presetId: p.id }));

  const results = [];
  for (const job of jobs) {
    let last: PipelineEvent | undefined;
    const { runId, ok } = await runPipeline({ ...job, origin }, (e) => (last = e));
    results.push({ job, runId, ok, summary: last?.message });
  }
  return Response.json({ ok: results.every((r) => r.ok), results });
}
