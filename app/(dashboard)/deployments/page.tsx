"use client";

import Link from "next/link";
import { ExternalIcon } from "../../_components/icons";
import { type DeploymentList, deploymentTone } from "../../_components/deployments";
import { EmptyState, ErrorNote, PageHeader, Panel, PlannedNote, SkeletonRows, StatusBadge, Time, useJson } from "../../_components/ui";

export default function DeploymentsPage() {
  const { data, error, loading, reload } = useJson<DeploymentList>("/api/deployments", 30000);
  return (
    <>
      <PageHeader
        title="Deployments"
        description={`Real preview deployments published by SlumberOps${data ? ` to the Vercel project ${data.project}` : ""}. Patches for your own repositories are not deployments and are not listed here.`}
      />
      <Panel title="Preview deployments">
        {loading ? (
          <SkeletonRows rows={5} />
        ) : error || data?.error ? (
          <ErrorNote title="Deployments could not be loaded" detail={error ?? data?.error} onRetry={reload} />
        ) : !data?.configured ? (
          <EmptyState title="Real deployments are turned off">
            Without <code className="font-mono text-xs">VERCEL_TOKEN</code>, previews are served by the app at <code className="font-mono text-xs">/preview</code>. See the setup guide to enable them.
          </EmptyState>
        ) : data.deployments.length === 0 ? (
          <EmptyState title="No deployments yet" action={<Link href="/#start" className="btn-primary">Start a run</Link>}>
            A full run of the links or accessibility example publishes one.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-rule text-xs text-faint">
                  <th scope="col" className="px-5 py-2.5 font-medium">Preview URL</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Source</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Deployment ID</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.deployments.map((d) => {
                  const t = deploymentTone(d.state);
                  return (
                    <tr key={d.id} className="border-b border-rule/60 last:border-b-0">
                      <td className="px-5 py-3">
                        <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-xs items-center gap-1.5 truncate font-mono text-xs text-text hover:text-accent">
                          <span className="truncate">{d.url.replace("https://", "")}</span>
                          <ExternalIcon className="shrink-0" />
                        </a>
                      </td>
                      <td className="px-3 py-3"><StatusBadge tone={t.tone}>{t.label}</StatusBadge></td>
                      <td className="px-3 py-3 text-xs text-muted">
                        {d.runId ? <Link href={`/runs/${d.runId}`} className="hover:text-accent">{d.preset ? `Example: ${d.preset}` : d.runId}</Link> : "Unknown"}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-faint">{d.id}</td>
                      <td className="px-5 py-3 text-right text-xs text-muted"><Time iso={d.createdAt} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="mt-4">
        <PlannedNote>
          Previews are uploaded directly from the verified files, so they have no Git branch or commit SHA. If a preview asks you to sign in, turn off
          Vercel Authentication on the previews project (Settings, Deployment Protection).
        </PlannedNote>
      </div>
    </>
  );
}
