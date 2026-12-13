"use client";

import { useRuns } from "../../_components/run-provider";
import { servicesList } from "../../_components/status";
import { PageHeader, Panel, SkeletonRows, StatusBadge } from "../../_components/ui";

const SETUP: Record<string, { env: string; doc: string }> = {
  eve: { env: "EVE_AGENT_URL", doc: "SETUP.md section 4" },
  board: { env: "BOARD_MODE=vercel", doc: "SETUP.md section 2" },
  droid: { env: "FACTORY_API_KEY", doc: "SETUP.md section 3" },
  sandbox: { env: "Vercel OIDC (automatic on Vercel)", doc: "SETUP.md section 1" },
  deploy: { env: "VERCEL_TOKEN, VERCEL_TEAM_ID", doc: "SETUP.md section 5" },
};

export default function IntegrationsPage() {
  const { health, healthError } = useRuns();
  return (
    <>
      <PageHeader
        title="Integrations"
        description="Connection status for each service, read from this deployment's configuration. A local stand-in runs the same step on the server so runs never stall."
      />
      <Panel>
        {healthError ? (
          <p className="px-5 py-6 text-sm text-fail">Could not read integration status.</p>
        ) : !health ? (
          <SkeletonRows rows={5} />
        ) : (
          <ul className="divide-y divide-rule/70">
            {servicesList(health).map((s) => (
              <li key={s.key} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] sm:items-center">
                <span className="flex items-center gap-3">
                  <s.Icon width={18} height={18} className="text-accent" />
                  <span>
                    <span className="block text-sm font-medium text-text">{s.name}</span>
                    <span className="block text-xs text-faint">{s.role}</span>
                  </span>
                </span>
                <span className="text-sm text-muted">
                  {s.detail}
                  <span className="block text-xs text-faint">
                    Configured by <code className="font-mono">{SETUP[s.key].env}</code>, see {SETUP[s.key].doc}
                  </span>
                </span>
                <StatusBadge tone={s.live ? "done" : "warn"}>{s.live ? "Connected" : "Local stand-in"}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <p className="mt-4 text-sm text-muted">
        Keys are set in Vercel project settings, never in this interface.{" "}
        <a className="text-accent hover:underline" href="https://github.com/Saurabhkaran11/slumberops/blob/main/SETUP.md" target="_blank" rel="noopener noreferrer">
          Open the setup guide
        </a>
      </p>
    </>
  );
}
