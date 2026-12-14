import { connection } from "next/server";
import { errorMessage } from "@/lib/util";

/** Real preview deployments created by SlumberOps, read from the Vercel REST API. */
export async function GET() {
  await connection();
  const token = process.env.VERCEL_TOKEN;
  const project = process.env.PREVIEW_PROJECT_NAME || "slumberops-previews";
  if (!token) return Response.json({ configured: false, project, deployments: [] });
  try {
    type Raw = { uid: string; url: string; state?: string; readyState?: string; created: number; target?: string | null; meta?: Record<string, string>; inspectorUrl?: string };
    // Every deployment of the previews project: 100 per page, following `pagination.next`.
    const all: Raw[] = [];
    let until: number | null = null;
    for (;;) {
      const qs = new URLSearchParams({ app: project, limit: "100" });
      if (process.env.VERCEL_TEAM_ID) qs.set("teamId", process.env.VERCEL_TEAM_ID);
      if (until) qs.set("until", String(until));
      const res = await fetch(`https://api.vercel.com/v6/deployments?${qs}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!res.ok) throw new Error(`Vercel API HTTP ${res.status}`);
      const body = (await res.json()) as { deployments: Raw[]; pagination?: { next?: number | null } };
      all.push(...body.deployments);
      const next = body.pagination?.next ?? null;
      if (!next || next === until || body.deployments.length === 0) break;
      until = next;
    }
    const deployments = all.map((d) => ({
      id: d.uid,
      url: `https://${d.url}`,
      state: d.readyState ?? d.state ?? "UNKNOWN",
      createdAt: new Date(d.created).toISOString(),
      target: d.target ?? "preview",
      runId: d.meta?.slumberopsRun ?? null,
      preset: d.meta?.slumberopsPreset ?? null,
      inspectorUrl: d.inspectorUrl ?? null,
    }));
    return Response.json({ configured: true, project, deployments }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ configured: true, project, deployments: [], error: errorMessage(err) });
  }
}
