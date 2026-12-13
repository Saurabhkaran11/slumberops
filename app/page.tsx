"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppearanceToggle } from "./_components/appearance";
import { MoonIcon, StatusMark } from "./_components/icons";
import { useRuns } from "./_components/run-provider";
import { STEPS } from "./_components/run-model";
import { StartPanel } from "./_components/start-panel";
import { RecentRuns, ServiceStatus, servicesList } from "./_components/status";
import { type BoardList, ErrorNote, Tooltip, useJson } from "./_components/ui";

export default function Landing() {
  const router = useRouter();
  const { health, healthError, presets, fastForward, setFastForward, running, start } = useRuns();
  const board = useJson<BoardList>("/api/backlog?limit=8", 30000);
  const [tab, setTab] = useState<"examples" | "custom">("examples");
  const [startError, setStartError] = useState<string | null>(null);

  const launch = async (payload: Parameters<typeof start>[0], title: string) => {
    setStartError(null);
    try {
      const runId = await start(payload, title);
      router.push(`/runs/${runId}`);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : String(err));
    }
  };
  const focusStart = (t: "examples" | "custom") => {
    setTab(t);
    document.getElementById("start")?.scrollIntoView({ behavior: "smooth", block: "start" });
    requestAnimationFrame(() => (t === "custom" ? document.getElementById("repo") : document.getElementById("tab-examples"))?.focus({ preventScroll: true }));
  };

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 border-b border-rule/70 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-text" aria-label="SlumberOps home">
            <MoonIcon width={20} height={20} className="text-moon" />
            <span className="text-base font-semibold tracking-tight">SlumberOps</span>
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-3">
            <AppearanceToggle />
            <Link href="/overview" className="btn-ghost">
              Dashboard
            </Link>
            <span className="hidden sm:block">{healthError ? <span className="text-sm text-fail">Services unreachable</span> : <ServiceStatus health={health} />}</span>
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl space-y-16 px-4 pb-20 pt-12 sm:px-6 sm:pt-20">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="max-w-3xl">
          <h1 id="hero-title" className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-text sm:text-6xl">
            Hand off a backlog task.
            <br />
            <span className="text-muted">Get back a tested fix.</span>
          </h1>
          <p className="mt-6 max-w-[60ch] text-base leading-relaxed text-muted sm:text-lg">
            Describe a bug or point at a repository. AI agents write the fix, an isolated sandbox proves it works, and you get a preview link and a patch.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => focusStart("custom")} className="btn-primary px-5 py-2.5 text-[15px]">
              Start a run
            </button>
            <button type="button" onClick={() => focusStart("examples")} className="btn-secondary px-5 py-2.5 text-[15px]">
              Try an example
            </button>
          </div>
        </section>

        {/* Services */}
        <section aria-labelledby="services-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="services-title" className="text-lg font-semibold text-text">
              The services behind every run
            </h2>
            <Link href="/integrations" className="text-sm text-accent hover:underline">
              Integration details
            </Link>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {health
              ? servicesList(health).map((s) => (
                  <li key={s.key} className="rounded-xl border border-rule bg-panel p-4">
                    <div className="flex items-center justify-between">
                      <s.Icon width={18} height={18} className="text-accent" />
                      <Tooltip label={s.detail}>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${s.live ? "text-pass" : "text-muted"}`}>
                          <StatusMark status={s.live ? "done" : "pending"} size={12} />
                          {s.live ? "Configured" : "Local fallback"}
                        </span>
                      </Tooltip>
                    </div>
                    <p className="mt-3 text-sm font-medium text-text">{s.name}</p>
                    <p className="mt-0.5 text-xs text-faint">{s.role}</p>
                  </li>
                ))
              : Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className="rounded-xl border border-rule bg-panel p-4" aria-hidden>
                    <span className="skeleton block h-4 w-8 rounded bg-raise" />
                    <span className="skeleton mt-4 block h-4 w-28 rounded bg-raise" />
                    <span className="skeleton mt-2 block h-3 w-36 rounded bg-raise" />
                  </li>
                ))}
          </ul>
          {healthError && <p className="mt-3 text-sm text-fail">Could not read service status. Runs may still work; reload to check again.</p>}
        </section>

        {/* Start */}
        <div className="space-y-3">
          <StartPanel
            tab={tab}
            onTabChange={setTab}
            presets={presets}
            fastForward={fastForward}
            onSpeedChange={setFastForward}
            busy={running}
            onRunPreset={(p) => launch({ presetId: p.id }, p.title)}
            onRunCustom={(repoUrl, tasks) =>
              launch({ repoUrl: repoUrl || undefined, tasks: tasks || undefined }, repoUrl ? repoUrl.replace(/^https?:\/\/github\.com\//, "") : tasks.split("\n")[0].slice(0, 80))
            }
          />
          {running && (
            <p className="text-sm text-muted">
              A run is in progress.{" "}
              <Link href="/workflows" className="text-accent hover:underline">
                Watch it
              </Link>
            </p>
          )}
          {startError && <ErrorNote title="The run could not start" detail={startError} />}
        </div>

        {/* Workflow */}
        <section aria-labelledby="flow-title">
          <h2 id="flow-title" className="text-lg font-semibold text-text">
            What happens in a run
          </h2>
          <p className="mt-1 text-sm text-muted">Six steps, each recorded on the task board. A step only turns green when its result is confirmed.</p>
          <ol className="mt-6 grid gap-6 md:grid-cols-6 md:gap-3">
            {STEPS.map((s, i) => (
              <li key={s.key} className="relative flex gap-3 md:flex-col md:gap-3">
                <div className="flex flex-col items-center md:flex-row">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-accent/50 bg-panel text-sm font-medium tabular-nums text-accent">{i + 1}</span>
                  {i < STEPS.length - 1 && <span aria-hidden className="mt-1 w-px flex-1 bg-rule md:ml-2 md:mt-0 md:h-px md:w-auto md:flex-1" />}
                </div>
                <div className="pb-2 md:pb-0">
                  <p className="text-sm font-medium text-text">{s.title}</p>
                  <p className="mt-0.5 text-xs text-faint">{s.service}</p>
                </div>
              </li>
            ))}
          </ol>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted" aria-label="Step status legend">
            <li className="flex items-center gap-1.5">
              <StatusMark status="pending" size={14} /> Waiting
            </li>
            <li className="flex items-center gap-1.5">
              <StatusMark status="active" size={14} /> Running
            </li>
            <li className="flex items-center gap-1.5">
              <StatusMark status="done" size={14} /> Completed
            </li>
            <li className="flex items-center gap-1.5">
              <StatusMark status="failed" size={14} /> Failed, opens with the reason
            </li>
          </ul>
        </section>

        <RecentRuns feed={board.data} />
      </main>

      <footer className="border-t border-rule/70">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-6 text-xs text-faint sm:px-6">
          <span>Built for Sleigh the Backlog, a Vercel, Factory and Orion hackathon. Sleep soundly.</span>
          <a href="https://github.com/Saurabhkaran11/slumberops" className="hover:text-text" target="_blank" rel="noopener noreferrer">
            Source and setup guide
          </a>
        </div>
      </footer>
    </div>
  );
}
