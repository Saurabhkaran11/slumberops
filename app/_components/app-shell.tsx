"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ActivityIcon,
  AgentIcon,
  LinkIcon,
  BacklogIcon,
  CrossIcon,
  DeployIcon,
  MenuIcon,
  MoonIcon,
  OverviewIcon,
  PlugIcon,
  ReviewIcon,
  SettingsIcon,
  WorkflowIcon,
} from "./icons";
import { AppearanceToggle } from "./appearance";
import { useRuns } from "./run-provider";
import { ServiceStatus } from "./status";

const NAV = [
  { href: "/overview", label: "Overview", Icon: OverviewIcon },
  { href: "/backlog", label: "Backlog", Icon: BacklogIcon },
  { href: "/workflows", label: "Workflows", Icon: WorkflowIcon },
  { href: "/examples", label: "Real-world examples", Icon: LinkIcon },
  { href: "/agents", label: "AI agents", Icon: AgentIcon },
  { href: "/reviews", label: "Patches and reviews", Icon: ReviewIcon },
  { href: "/deployments", label: "Deployments", Icon: DeployIcon },
  { href: "/activity", label: "Activity and logs", Icon: ActivityIcon },
  { href: "/integrations", label: "Integrations", Icon: PlugIcon },
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
];

function isActive(pathname: string, href: string) {
  if (href === "/workflows") return pathname.startsWith("/workflows") || pathname.startsWith("/runs");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { running, active } = useRuns();
  return (
    <ul className="space-y-0.5">
      {NAV.map(({ href, label, Icon }) => {
        const current = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                current ? "bg-raise font-medium text-text" : "text-muted hover:bg-raise/60 hover:text-text"
              }`}
            >
              <Icon className={current ? "text-accent" : "text-faint"} />
              <span className="flex-1">{label}</span>
              {href === "/workflows" && running && active && (
                <span className="flex items-center gap-1 text-xs text-accent">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                  <span className="sr-only">A run is</span> live
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-lg text-text" aria-label="SlumberOps home">
      <MoonIcon width={20} height={20} className="text-moon" />
      <span className="text-base font-semibold tracking-tight">SlumberOps</span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { health, healthError } = useRuns();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-rule/70 px-3 py-4 lg:flex">
        <div className="px-2.5 pb-5">
          <Brand />
        </div>
        <nav aria-label="Main">
          <NavList />
        </nav>
        <div className="mt-auto space-y-3 px-1">
          <Link href="/#start" className="btn-primary w-full justify-center">
            Start a run
          </Link>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-rule/70 bg-ink/90 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 lg:hidden">
              <button type="button" onClick={() => setOpen(true)} className="btn-ghost -ml-2 px-2" aria-label="Open navigation" aria-expanded={open} aria-controls="mobile-nav">
                <MenuIcon width={18} height={18} />
              </button>
              <Brand />
            </div>
            <span className="hidden text-sm text-faint lg:block">{NAV.find((n) => isActive(pathname, n.href))?.label ?? "Run"}</span>
            <div className="flex items-center gap-2">
              <AppearanceToggle />
              {/* Overview has the full service-health summary; avoid showing it twice there. */}
              {pathname === "/overview" ? null : healthError ? <span className="text-sm text-fail">Services unreachable</span> : <ServiceStatus health={health} />}
            </div>
          </div>
        </header>

        {/* Mobile drawer */}
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <button type="button" className="absolute inset-0 bg-black/60" aria-label="Close navigation" onClick={() => setOpen(false)} />
            <nav id="mobile-nav" aria-label="Main" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-rule bg-panel px-3 py-4">
              <div className="flex items-center justify-between px-2.5 pb-5">
                <Brand />
                <button type="button" onClick={() => setOpen(false)} className="btn-ghost px-2" aria-label="Close navigation">
                  <CrossIcon />
                </button>
              </div>
              <NavList onNavigate={() => setOpen(false)} />
              <Link href="/#start" onClick={() => setOpen(false)} className="btn-primary mt-auto justify-center">
                Start a run
              </Link>
            </nav>
          </div>
        )}

        <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
          {children}
        </main>
      </div>
    </div>
  );
}
