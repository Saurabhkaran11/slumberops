import { connection } from "next/server";
import { boardMode } from "@/lib/board";
import { droidEngine } from "@/lib/droid";
import { sandboxConfigured } from "@/lib/sandbox";
import { deployConfigured } from "@/lib/ship";
import { presetSummaries } from "@/lib/presets";
import type { IntegrationStatus } from "@/lib/types";

/** Which sponsor integrations are live vs. running on their local fallback. */
export async function GET() {
  await connection();
  const engine = droidEngine();
  const status: IntegrationStatus = {
    board: boardMode() === "vercel"
      ? { mode: "vercel", detail: "Team board in Vercel's API (OIDC)" }
      : { mode: "local-memory", detail: "In-process board (set BOARD_MODE=vercel)" },
    sandbox: sandboxConfigured()
      ? { mode: "vercel", detail: "Firecracker microVM, network deny-all" }
      : { mode: "local", detail: "Isolated local process (deploy to Vercel or set VERCEL_TOKEN/TEAM/PROJECT)" },
    droid: engine === "deterministic"
      ? { mode: "deterministic", detail: "Reviewed deterministic patches (set FACTORY_API_KEY)" }
      : engine === "workstream-daemon"
        ? { mode: "workstream-daemon", detail: "Factory Workstream on DROID_DAEMON_URL" }
        : engine === "factory-sandbox"
          ? { mode: "factory-sandbox", detail: "2 parallel Factory Droids inside a Vercel Sandbox" }
          : { mode: "factory", detail: "2 parallel Factory Droid sessions" },
    eve: process.env.EVE_AGENT_URL
      ? { mode: "remote", detail: "Deployed eve agent" }
      : { mode: "in-process", detail: "Same triage rules in-process (set EVE_AGENT_URL)" },
    deploy: deployConfigured()
      ? { mode: "vercel-api", detail: "Real Vercel preview deployments" }
      : { mode: "built-in-preview", detail: "Built-in /preview route (set VERCEL_TOKEN)" },
  };
  return Response.json({ ok: true, status, presets: presetSummaries() }, { headers: { "cache-control": "no-store" } });
}
