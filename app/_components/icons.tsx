import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true } as const;

export const CheckIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const CrossIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4.5 4.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
export const ChevronIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const ExternalIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9 3h4v4M13 3L7.5 8.5M11 9.5V13H3V5h3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const DownloadIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 2.5v7.5m0 0L5 7m3 3l3-3M3 12.5h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const ArrowLeftIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M10 4L6 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const MoonIcon = (p: P) => (
  <svg {...base} viewBox="0 0 24 24" {...p}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" fill="currentColor" />
  </svg>
);
export const LinkIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
export const AccessIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="8" cy="3.2" r="1.4" fill="currentColor" />
    <path d="M3.5 5.5L8 6.5l4.5-1M8 6.5v3m0 0l-2 4m2-4l2 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const ShieldIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 2l5 2v4c0 3-2.2 5.2-5 6-2.8-.8-5-3-5-6V4l5-2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M5.8 8l1.6 1.6L10.4 6.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Status mark used everywhere a step or check has a state: icon + shape, never color alone. */
export function StatusMark({ status, size = 20 }: { status: "done" | "active" | "failed" | "pending"; size?: number }) {
  const common = "grid shrink-0 place-items-center rounded-full";
  const style = { width: size, height: size };
  if (status === "done")
    return (
      <span className={`${common} bg-pass text-ink`} style={style}>
        <CheckIcon width={size * 0.7} height={size * 0.7} />
      </span>
    );
  if (status === "failed")
    return (
      <span className={`${common} bg-fail text-ink`} style={style}>
        <CrossIcon width={size * 0.65} height={size * 0.65} />
      </span>
    );
  if (status === "active")
    return <span className={`${common} spinner border-2 border-accent/25 border-t-accent`} style={style} />;
  return <span className={`${common} border-2 border-dashed border-rule`} style={style} />;
}

const stroke = { stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const OverviewIcon = (p: P) => (
  <svg {...base} {...p}><rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" {...stroke} /><rect x="9" y="2.5" width="4.5" height="4.5" rx="1" {...stroke} /><rect x="2.5" y="9" width="4.5" height="4.5" rx="1" {...stroke} /><rect x="9" y="9" width="4.5" height="4.5" rx="1" {...stroke} /></svg>
);
export const BacklogIcon = (p: P) => (
  <svg {...base} {...p}><path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" {...stroke} strokeWidth={1.7} /></svg>
);
export const WorkflowIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="3.5" cy="4" r="1.5" {...stroke} /><circle cx="12.5" cy="12" r="1.5" {...stroke} /><path d="M5 4h4a2 2 0 0 1 2 2v4.5" {...stroke} /></svg>
);
export const AgentIcon = (p: P) => (
  <svg {...base} {...p}><rect x="3" y="5" width="10" height="8" rx="2" {...stroke} /><path d="M8 2.5V5M6 9h.01M10 9h.01" {...stroke} strokeWidth={1.7} /></svg>
);
export const ReviewIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="4" cy="4" r="1.5" {...stroke} /><circle cx="4" cy="12" r="1.5" {...stroke} /><circle cx="12" cy="12" r="1.5" {...stroke} /><path d="M4 5.5v5M12 10.5V7a2 2 0 0 0-2-2H8" {...stroke} /></svg>
);
export const DeployIcon = (p: P) => (
  <svg {...base} {...p}><path d="M8 2.5l5.5 10h-11L8 2.5Z" {...stroke} /></svg>
);
export const ActivityIcon = (p: P) => (
  <svg {...base} {...p}><path d="M2 8h2.5l2-4.5 3 9 2-4.5H14" {...stroke} /></svg>
);
export const PlugIcon = (p: P) => (
  <svg {...base} {...p}><path d="M6 2.5V5M10 2.5V5M4.5 5h7v2.5A3.5 3.5 0 0 1 8 11a3.5 3.5 0 0 1-3.5-3.5V5ZM8 11v2.5" {...stroke} /></svg>
);
export const SettingsIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="8" cy="8" r="2" {...stroke} /><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1" {...stroke} /></svg>
);
export const MenuIcon = (p: P) => (
  <svg {...base} {...p}><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" {...stroke} /></svg>
);
export const SearchIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="7" cy="7" r="4.5" {...stroke} /><path d="M10.5 10.5L13.5 13.5" {...stroke} /></svg>
);
export const InfoIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="8" cy="8" r="6" {...stroke} /><path d="M8 7.2V11M8 5h.01" {...stroke} strokeWidth={1.7} /></svg>
);
export const BoardIcon = (p: P) => (
  <svg {...base} {...p}><rect x="2.5" y="2.5" width="11" height="11" rx="2" {...stroke} /><path d="M6.5 2.5v11M2.5 6.5h4" {...stroke} /></svg>
);
export const SandboxIcon = (p: P) => (
  <svg {...base} {...p}><path d="M8 2l5.2 3v6L8 14l-5.2-3V5L8 2Z" {...stroke} /><path d="M2.8 5L8 8l5.2-3M8 8v6" {...stroke} /></svg>
);
export const SunIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="8" cy="8" r="3" {...stroke} /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" {...stroke} /></svg>
);
export const MoonOutlineIcon = (p: P) => (
  <svg {...base} {...p}><path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5Z" {...stroke} /></svg>
);
export const GlassIcon = (p: P) => (
  <svg {...base} {...p}><rect x="2.5" y="3.5" width="11" height="9" rx="2.5" {...stroke} /><path d="M5 6.5l2-1.5M5 9l4-3" {...stroke} /></svg>
);
export const LockIcon = (p: P) => (
  <svg {...base} {...p}><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" {...stroke} /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" {...stroke} /></svg>
);
export const CartIcon = (p: P) => (
  <svg {...base} {...p}><path d="M1.5 2.5h2l1.6 7.5h7l1.4-5.5H4.3" {...stroke} /><circle cx="6.5" cy="13" r="1" {...stroke} /><circle cx="11.5" cy="13" r="1" {...stroke} /></svg>
);
export const UserIcon = (p: P) => (
  <svg {...base} {...p}><circle cx="8" cy="5.5" r="2.75" {...stroke} /><path d="M2.75 13.5c.6-2.6 2.7-4 5.25-4s4.65 1.4 5.25 4" {...stroke} /></svg>
);
