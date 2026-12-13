import type { Metadata } from "next";
import Link from "next/link";
import { REAL_WORLD, VERIFIED_ON, type RealWorldRef } from "@/lib/real-world";
import { PRESETS } from "@/lib/presets";
import { categoryLabel } from "../../_components/run-model";
import { ExternalIcon } from "../../_components/icons";
import { PageHeader, PriorityTag } from "../../_components/ui";

export const metadata: Metadata = { title: "Real-world examples" };

const STATUS_STYLE: Record<RealWorldRef["status"], string> = {
  Merged: "border-accent/40 text-accent",
  Published: "border-fail/40 text-fail",
  Closed: "border-rule text-muted",
  Open: "border-pass/40 text-pass",
};

export default function ExamplesPage() {
  return (
    <>
      <PageHeader
        title="Real-world examples"
        description={`Each SlumberOps example reproduces a kind of bug that real projects have filed and fixed. These are the public issues, pull requests and advisories it mirrors, checked on GitHub on ${new Date(VERIFIED_ON + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.`}
        actions={
          <Link href="/#start" className="btn-primary">
            Run an example
          </Link>
        }
      />
      <div className="space-y-6">
        {REAL_WORLD.map((cat) => {
          const preset = PRESETS.find((p) => p.id === cat.presetId);
          if (!preset) return null;
          return (
            <section key={cat.presetId} aria-labelledby={`rw-${cat.presetId}`} className="rounded-xl border border-rule bg-panel">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule px-4 py-4 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id={`rw-${cat.presetId}`} className="text-base font-semibold text-text">
                      {preset.title}
                    </h2>
                    <PriorityTag priority={preset.priority} />
                    <span className="rounded-md border border-rule px-1.5 py-0.5 text-xs text-muted">{categoryLabel(preset.category)}</span>
                  </div>
                  <p className="mt-1 max-w-3xl text-sm text-muted">{cat.summary}</p>
                </div>
                <div className="text-right text-xs text-faint">
                  SlumberOps patch type
                  <code className="mt-0.5 block font-mono text-sm text-text">{cat.patchType}</code>
                </div>
              </div>

              <div className="grid gap-0 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <div className="border-b border-rule/70 px-4 py-4 sm:px-5 lg:border-b-0 lg:border-r">
                  <h3 className="text-xs font-medium text-faint">What the example fixes</h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted">
                    {preset.backlogItems.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
                <div className="px-4 py-4 sm:px-5">
                  <h3 className="text-xs font-medium text-faint">The same bugs in real projects</h3>
                  <ul className="mt-2 divide-y divide-rule/70">
                    {cat.refs.map((r) => (
                      <li key={r.url} className="py-3 first:pt-1 last:pb-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-medium text-text">{r.repo}</span>
                          <span className="font-mono text-faint">{r.ref}</span>
                          <span className="text-faint">{r.kind}</span>
                          <span className={`rounded-full border px-2 py-0.5 ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                          <span className="rounded-full border border-rule px-2 py-0.5 text-muted">{r.changeType}</span>
                          <span className="text-faint">{r.date}</span>
                        </div>
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-start gap-1.5 text-sm text-accent hover:underline">
                          <span>{r.title}</span>
                          <ExternalIcon className="mt-1 shrink-0" />
                        </a>
                        <p className="mt-0.5 text-xs text-faint">Matches: {r.matches}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-6 text-xs text-faint">
        SlumberOps did not author these issues or pull requests. They are listed so you can see the kind of problem each example represents.
        Status is as of the check date and may have changed since.
      </p>
    </>
  );
}
