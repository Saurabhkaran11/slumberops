import type { FixtureFile, ShipResult } from "./types";
import { envInt, errorMessage, withTimeout } from "./util";

/**
 * Ship the verified fix.
 *
 * Live (VERCEL_TOKEN set): create a real Vercel preview deployment of the patched site
 *   through the REST API (POST /v13/deployments with inline files).
 * Fallback: SlumberOps' own preview route, which re-renders the verified patched fixture
 *   deterministically (/preview/<presetId>).
 */

export function deployConfigured(): boolean {
  return !!process.env.VERCEL_TOKEN;
}

export async function shipPreview(args: {
  origin: string;
  presetId: string;
  webRoot: string | null;
  files: FixtureFile[];
  allowRemote: boolean;
  runId: string;
}): Promise<ShipResult & { mode: "live" | "fallback"; detail: string }> {
  const builtIn = `${args.origin}/preview/${args.presetId}`;
  const fallback = (detail: string) => ({ previewUrl: builtIn, kind: "slumberops-preview" as const, mode: "fallback" as const, detail });

  if (!args.webRoot) return fallback("library fix (no web UI): built-in report preview");
  if (!deployConfigured()) return fallback("VERCEL_TOKEN not set: built-in preview route");
  if (!args.allowRemote) return fallback("fast-forward: built-in preview route");

  const prefix = args.webRoot.endsWith("/") ? args.webRoot : `${args.webRoot}/`;
  const deployFiles = args.files
    .filter((f) => f.path.startsWith(prefix))
    .map((f) => ({ file: f.path.slice(prefix.length), data: f.content }));

  try {
    return await withTimeout("vercel deploy", envInt("DEPLOY_TIMEOUT_MS", 20000), async (signal) => {
      const qs = process.env.VERCEL_TEAM_ID ? `?teamId=${encodeURIComponent(process.env.VERCEL_TEAM_ID)}` : "";
      const res = await fetch(`https://api.vercel.com/v13/deployments${qs}`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.VERCEL_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({
          name: process.env.PREVIEW_PROJECT_NAME || "slumberops-previews",
          files: deployFiles,
          projectSettings: { framework: null },
          meta: { slumberopsRun: args.runId, slumberopsPreset: args.presetId },
        }),
        signal,
      });
      const body = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!res.ok || !body.url) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
      return {
        previewUrl: `https://${body.url}`,
        kind: "vercel-deployment" as const,
        deploymentId: body.id,
        mode: "live" as const,
        detail: `Vercel deployment ${body.id}`,
      };
    });
  } catch (err) {
    return fallback(`Vercel deploy unavailable (${errorMessage(err)}): built-in preview route`);
  }
}
