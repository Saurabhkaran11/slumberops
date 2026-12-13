"use client";

import { useState } from "react";
import { AccessIcon, ChevronIcon, LinkIcon, ShieldIcon } from "./icons";

export type PresetSummary = {
  id: string;
  title: string;
  emoji: string;
  tagline: string;
  category: string;
  priority: string;
  backlogItems: string[];
};

const PRESET_ICON: Record<string, typeof LinkIcon> = {
  "broken-links": LinkIcon,
  accessibility: AccessIcon,
  "api-resilience": ShieldIcon,
};

type Props = {
  presets: PresetSummary[];
  fastForward: boolean;
  onSpeedChange: (fast: boolean) => void;
  onRunPreset: (p: PresetSummary) => void;
  onRunCustom: (repoUrl: string, tasks: string) => void;
  busy: boolean;
};

export function StartPanel({ presets, fastForward, onSpeedChange, onRunPreset, onRunCustom, busy }: Props) {
  const [tab, setTab] = useState<"examples" | "custom">("examples");
  const [repoUrl, setRepoUrl] = useState("");
  const [tasks, setTasks] = useState("");
  const repoInvalid = repoUrl.trim() !== "" && !/^https?:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(repoUrl.trim());

  return (
    <section aria-labelledby="start-heading" className="rounded-xl border border-rule bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 pt-4">
        <h2 id="start-heading" className="sr-only">
          Start a run
        </h2>
        <div role="tablist" aria-label="What to fix" className="-mb-px flex gap-5">
          {[
            { id: "examples", label: "Try an example" },
            { id: "custom", label: "Use your own repo" },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id as typeof tab)}
              className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
                tab === t.id ? "border-lamp text-text" : "border-transparent text-muted hover:text-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <SpeedSwitch fastForward={fastForward} onChange={onSpeedChange} disabled={busy} />
      </div>

      {tab === "examples" ? (
        <div role="tabpanel" id="panel-examples" aria-labelledby="tab-examples" className="p-2">
          <p className="px-3 pb-2 pt-2 text-sm text-muted">Each example is a small codebase with real bugs. Pick one to watch it get fixed.</p>
          <ul className="divide-y divide-rule/70">
            {(presets.length ? presets : SKELETON).map((p) => {
              const Icon = PRESET_ICON[p.id] ?? LinkIcon;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={!presets.length || busy}
                    onClick={() => onRunPreset(p)}
                    className="group flex w-full items-center gap-4 rounded-lg px-3 py-3.5 text-left transition-colors hover:bg-raise disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-rule bg-ink text-lamp">
                      <Icon width={18} height={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium text-text">{p.title}</span>
                        {p.backlogItems.length > 0 && <span className="text-xs text-faint">{p.backlogItems.length} reported issues</span>}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">{p.tagline}</span>
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 text-sm font-medium text-lamp sm:flex">
                      Run
                      <ChevronIcon className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <form
          role="tabpanel"
          id="panel-custom"
          aria-labelledby="tab-custom"
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!repoInvalid) onRunCustom(repoUrl.trim(), tasks.trim());
          }}
        >
          <div>
            <label htmlFor="repo" className="text-sm font-medium text-text">
              Public GitHub repository <span className="font-normal text-faint">(optional)</span>
            </label>
            <input
              id="repo"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://github.com/owner/repo"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              aria-invalid={repoInvalid}
              aria-describedby="repo-help"
              className="mt-1.5 w-full rounded-lg border border-rule bg-ink px-3 py-2.5 text-sm text-text placeholder:text-faint focus:border-lamp focus:outline-none"
            />
            <p id="repo-help" className={`mt-1.5 text-xs ${repoInvalid ? "text-fail" : "text-faint"}`}>
              {repoInvalid
                ? "Use the repository's main address, like https://github.com/owner/repo"
                : "We scan up to 40 HTML, JSX and Markdown files. Auto-fixes: missing alt text, unsafe new-tab links, missing page language."}
            </p>
          </div>
          <div>
            <label htmlFor="tasks" className="text-sm font-medium text-text">
              What should be fixed?
            </label>
            <textarea
              id="tasks"
              rows={3}
              placeholder={"Checkout page crashes when the payments API returns 503\nIcon buttons have no accessible name"}
              value={tasks}
              onChange={(e) => setTasks(e.target.value)}
              aria-describedby="tasks-help"
              className="mt-1.5 w-full resize-y rounded-lg border border-rule bg-ink px-3 py-2.5 text-sm text-text placeholder:text-faint focus:border-lamp focus:outline-none"
            />
            <p id="tasks-help" className="mt-1.5 text-xs text-faint">
              Plain English, one issue per line. Without a repo, the task runs on the matching example codebase.
            </p>
          </div>
          <button
            type="submit"
            disabled={busy || repoInvalid || (!repoUrl.trim() && !tasks.trim())}
            className="rounded-lg bg-lamp px-4 py-2.5 text-sm font-semibold text-ink transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Start run
          </button>
        </form>
      )}
    </section>
  );
}

function SpeedSwitch({ fastForward, onChange, disabled }: { fastForward: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  return (
    <fieldset className="mb-3 flex items-center gap-2" disabled={disabled}>
      <legend className="sr-only">Run speed</legend>
      <div className="inline-flex rounded-lg border border-rule bg-ink p-0.5 text-xs">
        {[
          { v: false, label: "Full run", hint: "About 1 minute. Uses the live services." },
          { v: true, label: "Quick demo", hint: "About 5 seconds. Runs the same steps locally." },
        ].map((o) => (
          <label
            key={o.label}
            title={o.hint}
            className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-lamp ${
              fastForward === o.v ? "bg-raise text-text" : "text-muted hover:text-text"
            }`}
          >
            <input type="radio" name="speed" className="sr-only" checked={fastForward === o.v} onChange={() => onChange(o.v)} />
            {o.label}
          </label>
        ))}
      </div>
      <span className="hidden text-xs text-faint md:inline">{fastForward ? "about 5 s, local" : "about 1 min, live"}</span>
    </fieldset>
  );
}

const SKELETON: PresetSummary[] = [1, 2, 3].map((i) => ({
  id: `s${i}`,
  title: "Loading example",
  emoji: "",
  tagline: " ",
  category: "",
  priority: "",
  backlogItems: [],
}));
