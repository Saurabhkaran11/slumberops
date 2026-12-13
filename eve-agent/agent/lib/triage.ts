export type TaskCategory = "seo-links" | "accessibility" | "api-resilience" | "security" | "correctness" | "chore";
export type TaskPriority = "P0" | "P1" | "P2";
export interface WorkstreamSubtask {
  id: string;
  droid: "diagnose-patch" | "verify-test";
  title: string;
  instructions: string;
}

/**
 * Deterministic triage rules. The same logic ships as the eve agent's `triage_backlog`
 * tool (mirrors lib/triage.ts in the SlumberOps app), so in-process and remote triage agree.
 */

export interface TriageResult {
  title: string;
  category: TaskCategory;
  priority: TaskPriority;
  confidence: number;
  rationale: string;
  items: string[];
  subtasks: WorkstreamSubtask[];
}

const RULES: Record<Exclude<TaskCategory, "chore">, RegExp[]> = {
  "seo-links": [/\blink/i, /\b404\b/, /\bseo\b/i, /meta/i, /\btitle\b/i, /sitemap/i, /redirect/i, /noopener/i, /href/i],
  accessibility: [/a11y/i, /accessib/i, /contrast/i, /\balt\b/i, /aria/i, /screen ?reader/i, /wcag/i, /label/i, /focus/i, /keyboard/i],
  "api-resilience": [/\bapi\b/i, /retr(y|ies)/i, /timeout/i, /\bhang/i, /\b5\d\d\b/, /crash/i, /upstream/i, /error handling/i, /flak/i, /resilien/i],
  security: [/secur/i, /\bxss\b/i, /inject/i, /travers/i, /pen ?test/i, /vulnerab/i, /\bmd5\b/i, /csrf/i, /phishing/i, /escap/i, /password/i, /\bcve\b/i],
  correctness: [/total/i, /rounding/i, /discount/i, /coupon/i, /checkout/i, /\bcart\b/i, /duplicate/i, /validat/i, /signup/i, /charged/i, /wrong (amount|value|result)/i, /off[- ]by[- ]one/i],
};

const P0 = [/crash/i, /outage/i, /\bhang/i, /\bdown\b/i, /security/i, /vulnerab/i, /\bxss\b/i, /inject/i, /travers/i, /data loss/i, /pag(e|es|ing) on-?call/i, /\b5\d\d\b/];
const P1 = [/broken/i, /charged/i, /duplicate/i, /rejects?/i, /\b404\b/, /contrast/i, /a11y/i, /accessib/i, /seo/i, /fails?/i];

export function splitItems(text: string): string[] {
  return text
    .split(/\n|;|(?:^|\s)[-*•]\s+/)
    .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter((s) => s.length > 2)
    .slice(0, 12);
}

export function triage(input: { text: string; repoUrl?: string }): TriageResult {
  const items = splitItems(input.text);
  const corpus = [input.text, input.repoUrl ?? ""].join("\n");

  const scores = Object.entries(RULES).map(([category, patterns]) => ({
    category: category as TaskCategory,
    score: patterns.reduce((n, re) => n + (re.test(corpus) ? 1 : 0), 0),
  }));
  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const total = scores.reduce((n, s) => n + s.score, 0);
  const category: TaskCategory = top.score === 0 ? "chore" : top.category;
  const confidence = total === 0 ? 0.35 : Math.min(0.98, 0.5 + (top.score / total) * 0.48);

  const priority: TaskPriority = P0.some((re) => re.test(corpus)) ? "P0" : P1.some((re) => re.test(corpus)) ? "P1" : "P2";

  const label: Record<TaskCategory, string> = {
    "seo-links": "Broken links & SEO hygiene",
    accessibility: "Accessibility & contrast fixes",
    "api-resilience": "API error resilience",
    security: "Security hardening",
    correctness: "Logic and data bugs",
    chore: "Repository chores",
  };

  const title = `${label[category]} (${items.length || 1} item${items.length === 1 ? "" : "s"})`;
  const bullet = (items.length ? items : [input.text.trim() || "Sweep the repository"]).map((i) => `- ${i}`).join("\n");

  const subtasks: WorkstreamSubtask[] = [
    {
      id: "diagnose-patch",
      droid: "diagnose-patch",
      title: "Diagnose & Patch",
      instructions: `Reproduce each backlog item, find the root cause, and apply the smallest safe patch in place.\nBacklog:\n${bullet}\nRun \`node verify.mjs\` until it exits 0. Do not delete or weaken checks.`,
    },
    {
      id: "verify-test",
      droid: "verify-test",
      title: "Verify & Test",
      instructions: `You run in parallel with the patching Droid, on a pristine copy of the code. Audit it independently: for each backlog item, name the root cause (file and line), the regression risk of fixing it, and whether verify.mjs has an automated check covering it.\nBacklog:\n${bullet}\nReport only: root causes, risks, and any additional checks worth adding.`,
    },
  ];

  const matched = scores.filter((s) => s.score > 0).map((s) => `${s.category}=${s.score}`);
  return {
    title,
    category,
    priority,
    confidence: Number(confidence.toFixed(2)),
    rationale: matched.length ? `keyword signals: ${matched.join(", ")}` : "no strong signal; routed to general chores",
    items,
    subtasks,
  };
}
