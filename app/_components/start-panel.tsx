"use client";

import Link from "next/link";
import { realWorldFor } from "@/lib/real-world";

import { useState } from "react";
import { AccessIcon, ChevronIcon, LinkIcon, ShieldIcon , LockIcon, CartIcon, UserIcon} from "./icons";
import { PriorityTag } from "./ui";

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
  "security-hardening": LockIcon,
  "checkout-totals": CartIcon,
  "signup-validation": UserIcon,
};

type Props = {
  tab?: "examples" | "custom";
  onTabChange?: (t: "examples" | "custom") => void;
  presets: PresetSummary[];
  fastForward: boolean;
  onSpeedChange: (fast: boolean) => void;
  onRunPreset: (p: PresetSummary) => void;
  onRunCustom: (repoUrl: string, tasks: string) => void;
  busy: boolean;
};

export function StartPanel({ tab: tabProp, onTabChange, presets, fastForward, onSpeedChange, onRunPreset, onRunCustom, busy }: Props) {
  const [tabState, setTabState] = useState<"examples" | "custom">("examples");
  const tab = tabProp ?? tabState;
  const setTab = (t: "examples" | "custom") => (onTabChange ? onTabChange(t) : setTabState(t));
  const [repoUrl, setRepoUrl] = useState("");
  const [tasks, setTasks] = useState("");
  const repoInvalid = repoUrl.trim() !== "" && !/^https?:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(repoUrl.trim());

  return (
    <section id="start" aria-labelledby="start-heading" className="scroll-mt-20 rounded-xl border border-rule bg-panel">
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
                tab === t.id ? "border-accent text-text" : "border-transparent text-muted hover:text-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <SpeedSwitch fastForward={fastForward} onChange={onSpeedChange} disabled={busy} />
      </div>

      {tab === "examples" ? (
        <div role="tabpanel" id="panel-examples" aria-labelledby="tab-examples" className="p-4 sm:p-5">
          <p className="pb-4 text-sm text-muted">Each example is a small codebase with real, reproducible bugs. Pick one to watch it get fixed and verified.</p>
          <ul className="grid gap-3 md:grid-cols-3">
            {(presets.length ? presets : SKELETON).map((p) => {
              const Icon = PRESET_ICON[p.id] ?? LinkIcon;
              const loading = !presets.length;
              return (
                <li key={p.id} className="flex flex-col rounded-lg border border-rule bg-ink p-4 transition-colors hover:border-accent/50">
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-lg border border-rule bg-panel text-accent">
                      <Icon width={18} height={18} />
                    </span>
                    {p.priority && <PriorityTag priority={p.priority} />}
                  </div>
                  <h3 className="mt-3 font-medium text-text">{loading ? <span className="skeleton block h-5 w-40 rounded bg-raise" /> : p.title}</h3>
                  <p className="mt-1 text-sm text-muted">{p.tagline}</p>
                  {p.backlogItems.length > 0 && (
                    <details className="group mt-3 text-sm">
                      <summary className="flex cursor-pointer list-none items-center gap-1 text-muted hover:text-text [&::-webkit-details-marker]:hidden">
                        <ChevronIcon className="transition-transform group-open:rotate-90" />
                        What it will fix ({p.backlogItems.length} reported issues)
                      </summary>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-faint">
                        {p.backlogItems.map((i) => (
                          <li key={i}>{i}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {realWorldFor(p.id) && (
                    <details className="group/rw mt-2 text-sm">
                      <summary className="flex cursor-pointer list-none items-center gap-1 text-muted hover:text-text [&::-webkit-details-marker]:hidden">
                        <ChevronIcon className="transition-transform group-open/rw:rotate-90" />
                        Seen in real projects ({realWorldFor(p.id)!.refs.length})
                      </summary>
                      <ul className="mt-2 space-y-2">
                        {realWorldFor(p.id)!.refs.map((r) => (
                          <li key={r.url} className="text-xs leading-snug">
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                              {r.repo} {r.ref}
                            </a>
                            <span className="text-faint">
                              {" "}
                              {r.kind}, {r.status.toLowerCase()}. {r.matches}.
                            </span>
                          </li>
                        ))}
                      </ul>
                      <Link href="/examples" className="mt-2 inline-block text-xs text-accent hover:underline">
                        All real-world examples
                      </Link>
                    </details>
                  )}
                  <div className="mt-auto pt-4">
                    <button
                      type="button"
                      disabled={loading || busy}
                      onClick={() => onRunPreset(p)}
                      aria-label={`Run example: ${p.title}`}
                      className="btn-secondary w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy ? "A run is in progress" : "Run this example"}
                    </button>
                  </div>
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
              className="mt-1.5 w-full rounded-lg border border-rule bg-ink px-3 py-2.5 text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none"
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
              className="mt-1.5 w-full resize-y rounded-lg border border-rule bg-ink px-3 py-2.5 text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <p id="tasks-help" className="mt-1.5 text-xs text-faint">
              Plain English, one issue per line. Without a repo, the task runs on the matching example codebase.
            </p>
          </div>
          <button
            type="submit"
            disabled={busy || repoInvalid || (!repoUrl.trim() && !tasks.trim())}
            className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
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
            className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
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
  title: "",
  emoji: "",
  tagline: " ",
  category: "",
  priority: "",
  backlogItems: [],
}));
