/**
 * Real issues, pull requests and advisories from public repositories that match the bugs in each
 * example. Every entry was checked against the GitHub API on 2026-12-13 (title, number, state,
 * merge date). Status is as of that day. This is reference material, not run data.
 */
export type RealWorldRef = {
  repo: string;
  ref: string;
  kind: "Issue" | "Pull request" | "Security advisory";
  status: "Open" | "Closed" | "Merged" | "Published";
  /** The kind of change a fix for this is: what the PR would be labelled. */
  changeType: "Bug fix" | "Security fix" | "Accessibility fix" | "Docs fix" | "Feature request";
  title: string;
  url: string;
  date: string;
  /** Which bug in the SlumberOps example this mirrors. */
  matches: string;
};

export type RealWorldCategory = {
  presetId: string;
  /** Conventional-commit style type of the patch SlumberOps produces for this example. */
  patchType: string;
  summary: string;
  refs: RealWorldRef[];
};

export const VERIFIED_ON = "2026-12-13";

export const REAL_WORLD: RealWorldCategory[] = [
  {
    presetId: "broken-links",
    patchType: "fix(links)",
    summary: "Dead links pile up in docs and marketing pages until someone sweeps them, even in the biggest projects.",
    refs: [
      { repo: "mdn/content", ref: "#45861", kind: "Pull request", status: "Merged", changeType: "Docs fix", title: "Fix broken links", url: "https://github.com/mdn/content/pull/45861", date: "2026-09-28", matches: "Links that point at pages that no longer exist" },
      { repo: "vercel/next.js", ref: "#67415", kind: "Pull request", status: "Merged", changeType: "Docs fix", title: "Fix Dead Links in @neshca/cache-handler-redis example README.md", url: "https://github.com/vercel/next.js/pull/67415", date: "2024-07-04", matches: "Dead links in a README" },
      { repo: "vercel/next.js", ref: "#101594", kind: "Pull request", status: "Open", changeType: "Docs fix", title: "docs: fix dead links (13 files)", url: "https://github.com/vercel/next.js/pull/101594", date: "2026-11-11", matches: "A batch of dead links across many files, still waiting for review" },
    ],
  },
  {
    presetId: "accessibility",
    patchType: "fix(a11y)",
    summary: "Low contrast and unnamed controls are among the most common accessibility bugs, including in mature component libraries.",
    refs: [
      { repo: "mui/material-ui", ref: "#30084", kind: "Issue", status: "Open", changeType: "Accessibility fix", title: "[chip] Labels have insufficient color contrast when 'outlined' and 'color' variants applied", url: "https://github.com/mui/material-ui/issues/30084", date: "2021-12-06", matches: "Text that fails WCAG contrast" },
      { repo: "mui/material-ui", ref: "#21122", kind: "Pull request", status: "Merged", changeType: "Accessibility fix", title: "[Skeleton] Improve contrast on light themes", url: "https://github.com/mui/material-ui/pull/21122", date: "2020-05-24", matches: "Raising contrast to a readable level" },
      { repo: "shadcn-ui/ui", ref: "#10421", kind: "Pull request", status: "Open", changeType: "Accessibility fix", title: "fix(a11y): add aria-label to Data Table filter inputs", url: "https://github.com/shadcn-ui/ui/pull/10421", date: "2026-04-17", matches: "Inputs with no accessible name for screen readers" },
    ],
  },
  {
    presetId: "api-resilience",
    patchType: "fix(api)",
    summary: "Retries and timeouts are left to every app to get right, and hung or flaky upstreams are a classic cause of incidents.",
    refs: [
      { repo: "axios/axios", ref: "#934", kind: "Issue", status: "Closed", changeType: "Feature request", title: "Is it possible to add a retry method to axios?", url: "https://github.com/axios/axios/issues/934", date: "2017-06-02", matches: "No retry on transient failures" },
      { repo: "node-fetch/node-fetch", ref: "#1626", kind: "Issue", status: "Closed", changeType: "Bug fix", title: "Timeout behaviour gotcha in nodejs", url: "https://github.com/node-fetch/node-fetch/issues/1626", date: "2022-08-17", matches: "Requests that hang because the timeout does not cut them off" },
    ],
  },
  {
    presetId: "security-hardening",
    patchType: "fix(security)",
    summary: "Open redirects, XSS and path traversal keep showing up in widely used frameworks and get fixed as security releases.",
    refs: [
      { repo: "expressjs/express", ref: "GHSA-rv95-896h-c2vc", kind: "Security advisory", status: "Published", changeType: "Security fix", title: "Express.js Open Redirect in malformed URLs (CVE-2024-29041), fixed in 4.19.2", url: "https://github.com/expressjs/express/security/advisories/GHSA-rv95-896h-c2vc", date: "2024-03-25", matches: "Open redirect" },
      { repo: "strapi/strapi", ref: "#8440", kind: "Pull request", status: "Merged", changeType: "Security fix", title: "Fix XSS security with the wysiwyg preview", url: "https://github.com/strapi/strapi/pull/8440", date: "2020-10-22", matches: "User content rendered as raw HTML (XSS)" },
      { repo: "vitejs/vite", ref: "#22161", kind: "Pull request", status: "Merged", changeType: "Security fix", title: "fix: avoid path traversal with optimize deps sourcemap handler", url: "https://github.com/vitejs/vite/pull/22161", date: "2026-04-06", matches: "Path traversal out of an allowed folder" },
    ],
  },
  {
    presetId: "checkout-totals",
    patchType: "fix(pricing)",
    summary: "Rounding drift, stacking coupons and shipping thresholds are long-running bug classes in real e-commerce platforms.",
    refs: [
      { repo: "woocommerce/woocommerce", ref: "#503", kind: "Issue", status: "Closed", changeType: "Bug fix", title: "Coupon applied twice", url: "https://github.com/woocommerce/woocommerce/issues/503", date: "2012-01-16", matches: "A discount code applied twice" },
      { repo: "woocommerce/woocommerce", ref: "#53315", kind: "Issue", status: "Closed", changeType: "Bug fix", title: "[Bug] Store ignores minimum cart total free shipping setting when cart total > 100", url: "https://github.com/woocommerce/woocommerce/issues/53315", date: "2024-11-29", matches: "Free-shipping threshold applied wrongly" },
      { repo: "medusajs/medusa", ref: "#13734", kind: "Issue", status: "Closed", changeType: "Bug fix", title: "[Bug]: Rounding error in order line items with decimal quantities (fractional cents not rounded before tax)", url: "https://github.com/medusajs/medusa/issues/13734", date: "2025-10-10", matches: "Totals off by fractions of a cent" },
      { repo: "medusajs/medusa", ref: "#15303", kind: "Pull request", status: "Merged", changeType: "Bug fix", title: "fix(core-flows,payment): Fix rounding issue on refund creation", url: "https://github.com/medusajs/medusa/pull/15303", date: "2026-05-05", matches: "Fixing money rounding" },
    ],
  },
  {
    presetId: "signup-validation",
    patchType: "fix(auth)",
    summary: "Treating emails as case-sensitive creates duplicate accounts and failed logins; auth providers have shipped fixes for exactly this.",
    refs: [
      { repo: "supabase/auth", ref: "#89", kind: "Issue", status: "Closed", changeType: "Bug fix", title: "email addresses are case sensitive / not normalized", url: "https://github.com/supabase/auth/issues/89", date: "2021-04-22", matches: "Same email in different case treated as two users" },
      { repo: "supabase/auth", ref: "#110", kind: "Pull request", status: "Merged", changeType: "Bug fix", title: "fix: case-insensitive user emails - issue #89", url: "https://github.com/supabase/auth/pull/110", date: "2021-07-02", matches: "Normalising emails before storing and comparing" },
      { repo: "nextauthjs/next-auth", ref: "#4716", kind: "Issue", status: "Closed", changeType: "Bug fix", title: "Email provider bug with case sensitivity & custom magic code implementation", url: "https://github.com/nextauthjs/next-auth/issues/4716", date: "2022-06-15", matches: "Email case sensitivity breaking sign-in" },
    ],
  },
];

export const realWorldFor = (presetId: string) => REAL_WORLD.find((c) => c.presetId === presetId) ?? null;
