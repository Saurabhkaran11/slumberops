"use client";

import { useState } from "react";
import { type ThemePref, useAppearance } from "../../_components/appearance";
import { useRuns } from "../../_components/run-provider";
import { PageHeader, Panel, PlannedNote } from "../../_components/ui";

export default function SettingsPage() {
  const { fastForward, setFastForward, history } = useRuns();
  const [cleared, setCleared] = useState(false);
  const { appearance, update } = useAppearance();
  return (
    <>
      <PageHeader title="Settings" description="Preferences for this browser. Service keys and server configuration live in Vercel project settings." />
      <div className="space-y-6">
        <Panel title="Appearance">
          <div className="space-y-5 px-5 py-4">
            <fieldset>
              <legend className="text-sm font-medium text-text">Theme</legend>
              <div className="mt-2 inline-flex rounded-lg border border-rule bg-ink p-0.5" role="radiogroup" aria-label="Theme">
                {(["dark", "light", "system"] as ThemePref[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={appearance.theme === t}
                    onClick={() => update({ theme: t })}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${appearance.theme === t ? "bg-raise text-text" : "text-muted hover:text-text"}`}
                  >
                    {t === "dark" ? "Dark" : t === "light" ? "Light" : "Match system"}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex cursor-pointer items-start justify-between gap-4">
              <span>
                <span className="block text-sm font-medium text-text">Liquid glass</span>
                <span className="block text-sm text-muted">Translucent, blurred surfaces over an ambient sky. Turned off automatically if your system asks for reduced transparency.</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={appearance.glass}
                onChange={(e) => update({ glass: e.target.checked })}
                className="mt-1 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full border border-rule bg-raise transition-colors before:block before:h-4 before:w-4 before:translate-x-0.5 before:rounded-full before:bg-muted before:transition-transform checked:border-accent checked:bg-accent checked:before:translate-x-4 checked:before:bg-on-accent"
              />
            </label>
            <p className="text-xs text-faint">Saved in this browser.</p>
          </div>
        </Panel>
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
