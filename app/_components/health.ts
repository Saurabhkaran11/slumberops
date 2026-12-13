import type { IntegrationStatus } from "@/lib/types";
import type { RunSummary } from "@/lib/board-read";

export type HealthState = "connected" | "degraded" | "fallback" | "disconnected" | "unknown";
export type ServiceKey = "eve" | "board" | "droid" | "sandbox" | "deploy";

export const HEALTH_LABEL: Record<HealthState, string> = {
  connected: "Connected",
  degraded: "Degraded",
  fallback: "Local fallback",
  disconnected: "Disconnected",
  unknown: "Unknown",
};
export const HEALTH_DOT: Record<HealthState, string> = {
  connected: "bg-pass",
  degraded: "bg-warn",
  fallback: "bg-faint",
  disconnected: "bg-fail",
  unknown: "border border-faint bg-transparent",
};

export type ServiceHealth = { key: ServiceKey; name: string; state: HealthState; why: string };

const NAMES: Record<ServiceKey, string> = {
  eve: "eve agent",
  board: "Vercel Board",
  droid: "Factory Droids",
  sandbox: "Vercel Sandbox",
  deploy: "Vercel Deployments",
};

/** Is the hosted provider configured on the server? (From /api/health, which reads configuration, not traffic.) */
export function configured(h: IntegrationStatus, k: ServiceKey) {
  return k === "eve" ? h.eve.mode === "remote"
    : k === "board" ? h.board.mode === "vercel"
    : k === "droid" ? h.droid.mode !== "deterministic"
    : k === "sandbox" ? h.sandbox.mode === "vercel"
    : h.deploy.mode === "vercel-api";
}

/**
 * Health = configuration plus evidence from the most recent run that recorded this provider.
 * Connected: configured and last used successfully. Degraded: configured, but the last run fell back.
 * Local fallback: not configured, the step runs on this server. Unknown: configured, no run evidence yet.
 * Disconnected: the health or board endpoint could not be reached.
 */
export function serviceHealth(h: IntegrationStatus | null, runs: RunSummary[] | null, opts: { healthError?: boolean; boardError?: boolean; boardMode?: string } = {}): ServiceHealth[] {
  return (Object.keys(NAMES) as ServiceKey[]).map((key) => {
    const name = NAMES[key];
    if (opts.healthError || !h) return { key, name, state: opts.healthError ? "disconnected" : "unknown", why: opts.healthError ? "The health endpoint did not respond." : "Checking…" };
    if (!configured(h, key)) return { key, name, state: "fallback", why: h[key].detail };
    if (key === "board") {
      if (opts.boardError) return { key, name, state: "disconnected", why: "Configured, but reading the board just failed." };
      if (opts.boardMode === "vercel") return { key, name, state: "connected", why: "Read live from the Vercel Board just now." };
      return { key, name, state: "unknown", why: "Configured. Waiting for the board to answer." };
    }
    const evidence = (runs ?? []).map((r) => {
      if (key === "sandbox") return r.verification ? (r.verification.runtime === "vercel-sandbox" ? "live" : "fallback") : null;
      if (key === "deploy") return r.outcome && r.outcome.kind !== "patch" && r.outcome.kind !== "repository-link" ? (r.outcome.kind === "vercel-deployment" ? "live" : "fallback") : null;
      const v = r.providers?.[key];
      return v === "live" || v === "fallback" ? v : null;
    });
    const latest = evidence.find((e) => e !== null) ?? null;
    if (latest === "live") return { key, name, state: "connected", why: "Configured, and used by the most recent run that needed it." };
    if (latest === "fallback") return { key, name, state: "degraded", why: "Configured, but the most recent run fell back to the local stand-in." };
    return { key, name, state: "unknown", why: "Configured. No recent run has recorded using it yet." };
  });
}
