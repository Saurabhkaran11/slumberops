export type Deployment = { id: string; url: string; state: string; createdAt: string; target: string; runId: string | null; preset: string | null; inspectorUrl: string | null };
export type DeploymentList = { configured: boolean; project: string; deployments: Deployment[]; error?: string };
export type ActivityEvent = { id: string; taskId: string; runId: string | null; task: string; text: string; kind: string; createdAt: string | null };
export type ActivityList = { mode: string; events: ActivityEvent[]; error?: string };

export function deploymentTone(state: string): { tone: "done" | "failed" | "active" | "pending"; label: string } {
  if (state === "READY") return { tone: "done", label: "Ready" };
  if (state === "ERROR") return { tone: "failed", label: "Error" };
  if (state === "CANCELED") return { tone: "failed", label: "Canceled" };
  if (state === "BUILDING" || state === "INITIALIZING") return { tone: "active", label: "Building" };
  if (state === "QUEUED") return { tone: "pending", label: "Queued" };
  return { tone: "pending", label: state.toLowerCase() };
}
