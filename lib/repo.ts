import type { FixtureFile } from "./types";
import { envInt, withTimeout } from "./util";

/**
 * Custom repo mode: pull a bounded slice of a public GitHub repo, then scan & auto-fix it
 * with `scanAndFix`. The exact same function is serialized into the sandbox verify script,
 * so the server's patch and the sandbox's verification agree by construction.
 */

export interface RepoSnapshot {
  owner: string;
  repo: string;
  branch: string;
  files: FixtureFile[];
  allPaths: string[];
}

export function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  const m = url.trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/.*)?$/i);
  return m ? { owner: m[1], repo: m[2] } : null;
}

const SCANNABLE = /\.(html?|jsx|tsx|mdx?|vue|svelte|js|mjs|ts)$/i;
const SKIP = /(^|\/)(node_modules|dist|build|out|vendor|\.next|coverage|\.git)\//;
const RANK = (p: string) => (/\.(html?|jsx|tsx|vue|svelte)$/i.test(p) ? 0 : /\.mdx?$/i.test(p) ? 1 : 2);

export async function fetchRepo(url: string): Promise<RepoSnapshot> {
  const parsed = parseGitHubUrl(url);
  if (!parsed) throw new Error("Not a GitHub repository URL (expected https://github.com/owner/repo)");
  const { owner, repo } = parsed;
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "user-agent": "slumberops" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  return withTimeout("github fetch", envInt("GITHUB_TIMEOUT_MS", 12000), async (signal) => {
    const meta = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers, signal });
    if (meta.status === 404) throw new Error(`${owner}/${repo} not found or not public`);
    if (!meta.ok) throw new Error(`GitHub API HTTP ${meta.status}${meta.status === 403 ? " (rate limited: set GITHUB_TOKEN)" : ""}`);
    const { default_branch: branch } = (await meta.json()) as { default_branch: string };

    const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers, signal });
    if (!treeRes.ok) throw new Error(`GitHub tree HTTP ${treeRes.status}`);
    const tree = (await treeRes.json()) as { tree: Array<{ path: string; type: string; size?: number }> };
    const allPaths = tree.tree.filter((t) => t.type === "blob").map((t) => t.path);
    const picked = tree.tree
      .filter((t) => t.type === "blob" && SCANNABLE.test(t.path) && !SKIP.test(t.path) && (t.size ?? 0) < 60_000)
      .sort((a, b) => RANK(a.path) - RANK(b.path) || a.path.length - b.path.length)
      .slice(0, envInt("REPO_MAX_FILES", 40));

    const files: FixtureFile[] = [];
    const queue = [...picked];
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const raw = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${next.path.split("/").map(encodeURIComponent).join("/")}`, { signal });
          if (raw.ok) files.push({ path: next.path, content: await raw.text() });
        }
      }),
    );
    files.sort((a, b) => a.path.localeCompare(b.path));
    return { owner, repo, branch, files, allPaths };
  });
}

export interface ScanFinding {
  rule: string;
  path: string;
  count: number;
  fixable: boolean;
}

/**
 * Self-contained (no imports, no closures) so `scanAndFix.toString()` runs verbatim in the sandbox.
 */
export function scanAndFix(
  files: Array<{ path: string; content: string }>,
  allPaths: string[],
): { findings: Array<{ rule: string; path: string; count: number; fixable: boolean }>; fixed: Array<{ path: string; content: string }> } {
  const findings: Array<{ rule: string; path: string; count: number; fixable: boolean }> = [];
  const known = new Set(allPaths);
  const fixed: Array<{ path: string; content: string }> = [];
  for (const file of files) {
    let src = file.content;
    const isMarkup = /\.(html?|jsx|tsx|vue|svelte|mdx)$/i.test(file.path);
    const isHtml = /\.html?$/i.test(file.path);
    const isCode = /\.(jsx?|tsx?|mjs)$/i.test(file.path);
    const isMd = /\.mdx?$/i.test(file.path);
    if (isMarkup) {
      let n = 0;
      src = src.replace(/<img\b(?![^>]*\balt=)([^>]*?)(\/?)>/g, (_m: string, attrs: string, slash: string) => {
        n++;
        return "<img" + attrs.replace(/\s+$/, "") + ' alt=""' + (slash ? " /" : "") + ">";
      });
      if (n) findings.push({ rule: "img-missing-alt", path: file.path, count: n, fixable: true });
      let b = 0;
      src = src.replace(/<a\b(?![^>]*\brel=)([^>]*\btarget=["']_blank["'][^>]*)>/g, (_m: string, attrs: string) => {
        b++;
        return "<a" + attrs + ' rel="noopener noreferrer">';
      });
      if (b) findings.push({ rule: "target-blank-without-noopener", path: file.path, count: b, fixable: true });
    }
    if (isHtml && /<html(?![^>]*\blang=)[^>]*>/i.test(src)) {
      src = src.replace(/<html(?![^>]*\blang=)([^>]*)>/i, '<html lang="en"$1>');
      findings.push({ rule: "html-missing-lang", path: file.path, count: 1, fixable: true });
    }
    if (isMd) {
      const dir = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/") + 1) : "";
      let dead = 0;
      for (const m of src.matchAll(/\]\((?!https?:|mailto:|#|\/)([^)\s#?]+)/g)) {
        const parts = (dir + m[1]).split("/");
        const stack: string[] = [];
        for (const p of parts) {
          if (p === "..") stack.pop();
          else if (p && p !== ".") stack.push(p);
        }
        const target = stack.join("/");
        if (!known.has(target) && !known.has(target.replace(/\/$/, "") + "/README.md") && !allPaths.some((k) => k.startsWith(target + "/"))) dead++;
      }
      if (dead) findings.push({ rule: "markdown-dead-relative-link", path: file.path, count: dead, fixable: false });
    }
    if (isCode) {
      const calls = (src.match(/\bfetch\(/g) || []).length;
      if (calls && !/\bsignal\b|AbortSignal|timeout/i.test(src)) findings.push({ rule: "fetch-without-timeout", path: file.path, count: calls, fixable: false });
    }
    const todos = (src.match(/\b(TODO|FIXME|HACK)\b/g) || []).length;
    if (todos) findings.push({ rule: "todo-fixme", path: file.path, count: todos, fixable: false });
    if (src !== file.content) fixed.push({ path: file.path, content: src });
  }
  return { findings, fixed };
}

/** Sandbox verify script: re-scan the patched snapshot; every auto-fixable finding must be gone. */
export function repoVerifyScript(allPaths: string[]): string {
  return `import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const scanAndFix = ${scanAndFix.toString()};
const root = "repo";
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(root).map((p) => ({ path: relative(root, p), content: readFileSync(p, "utf8") }));
const allPaths = ${JSON.stringify(allPaths.slice(0, 5000))};
const { findings } = scanAndFix(files, allPaths);
const sum = (rule) => findings.filter((f) => f.rule === rule).reduce((n, f) => n + f.count, 0);
const checks = [
  { name: "Images have alt attributes", pass: sum("img-missing-alt") === 0, detail: sum("img-missing-alt") + " remaining" },
  { name: 'target="_blank" links use rel="noopener"', pass: sum("target-blank-without-noopener") === 0, detail: sum("target-blank-without-noopener") + " remaining" },
  { name: "HTML documents declare lang", pass: sum("html-missing-lang") === 0, detail: sum("html-missing-lang") + " remaining" },
  { name: "Advisory: dead relative Markdown links", pass: true, detail: sum("markdown-dead-relative-link") + " flagged for review" },
  { name: "Advisory: fetch() without timeout/abort", pass: true, detail: sum("fetch-without-timeout") + " call(s) flagged for review" },
  { name: "Advisory: TODO/FIXME markers", pass: true, detail: sum("todo-fixme") + " found" },
  { name: "Files scanned", pass: files.length > 0, detail: files.length + " files" },
];
const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;
}
