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
    return <span className={`${common} spinner border-2 border-lamp/25 border-t-lamp`} style={style} />;
  return <span className={`${common} border-2 border-dashed border-rule`} style={style} />;
}
