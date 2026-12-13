"use client";

import { useState } from "react";
import { useRuns } from "../../_components/run-provider";
import { PageHeader, Panel, PlannedNote } from "../../_components/ui";

export default function SettingsPage() {
  const { fastForward, setFastForward, history } = useRuns();
  const [cleared, setCleared] = useState(false);
  return (
    <>
      <PageHeader title="Settings" description="Preferences for this browser. Service keys and server configuration live in Vercel project settings." />
      <div className="space-y-6">
        <Panel title="Default run speed">
          <fieldset className="space-y-3 px-5 py-4">
            <legend className="sr-only">Default run speed</legend>
            {[
              { v: false, label: "Full run", hint: "About 1 minute. Uses the live services: eve, Factory Droids, Vercel Sandbox and Vercel Deployments." },
              { v: true, label: "Quick demo", hint: "About 5 seconds. Runs the same steps on the server without the hosted services." },
            ].map((o) => (
              <label key={o.label} className="flex cursor-pointer gap-3 rounded-lg border border-rule px-4 py-3 has-[:checked]:border-accent/60 has-[:checked]:bg-accent/5">
                <input type="radio" name="speed" className="mt-1 accent-[var(--color-accent)]" checked={fastForward === o.v} onChange={() => setFastForward(o.v)} />
                <span>
                  <span className="block text-sm font-medium text-text">{o.label}</span>
                  <span className="block text-sm text-muted">{o.hint}</span>
                </span>
              </label>
            ))}
            <p className="text-xs text-faint">Saved in this browser.</p>
          </fieldset>
        </Panel>
        <Panel title="Session history">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p className="text-sm text-muted">
              {history.length} run{history.length === 1 ? "" : "s"} with full detail are kept in this tab. The board keeps every run regardless.
            </p>
            <button
              type="button"
              className="btn-secondary"
              disabled={history.length === 0}
              onClick={() => {
                if (!window.confirm("Clear the run details kept in this tab? Board records are not affected.")) return;
                sessionStorage.removeItem("slumberops.session-runs");
                setCleared(true);
              }}
            >
              Clear session history
            </button>
          </div>
          {cleared && <p className="px-5 pb-4 text-sm text-pass" role="status">Cleared. Reload the page to finish.</p>}
        </Panel>
        <PlannedNote>Team members, notification rules and repository connections need accounts and a database, which SlumberOps does not have yet.</PlannedNote>
      </div>
    </>
  );
}
