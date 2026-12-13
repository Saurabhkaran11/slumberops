import type { FileDiff, FixtureFile } from "./types";

type Op = { kind: " " | "+" | "-"; line: string };

/** Line-level LCS diff. Fixture files are small, so O(n*m) is fine. */
function diffLines(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ kind: " ", line: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: "-", line: a[i++] });
    } else {
      ops.push({ kind: "+", line: b[j++] });
    }
  }
  while (i < n) ops.push({ kind: "-", line: a[i++] });
  while (j < m) ops.push({ kind: "+", line: b[j++] });
  return ops;
}

/** Unified diff with 2 lines of context. */
export function unifiedDiff(path: string, before: string, after: string): FileDiff {
  const ops = diffLines(before.split("\n"), after.split("\n"));
  const ctx = 2;
  const keep = new Array<boolean>(ops.length).fill(false);
  ops.forEach((op, idx) => {
    if (op.kind === " ") return;
    for (let k = Math.max(0, idx - ctx); k <= Math.min(ops.length - 1, idx + ctx); k++) keep[k] = true;
  });
  const out: string[] = [`--- a/${path}`, `+++ b/${path}`];
  let lastKept = -2;
  ops.forEach((op, idx) => {
    if (!keep[idx]) return;
    if (idx !== lastKept + 1) out.push("@@");
    out.push(`${op.kind}${op.line}`);
    lastKept = idx;
  });
  return {
    path,
    diff: out.join("\n"),
    additions: ops.filter((o) => o.kind === "+").length,
    deletions: ops.filter((o) => o.kind === "-").length,
  };
}

export function diffFileSets(before: FixtureFile[], after: FixtureFile[]): FileDiff[] {
  const prev = new Map(before.map((f) => [f.path, f.content]));
  return after
    .filter((f) => prev.get(f.path) !== f.content)
    .map((f) => unifiedDiff(f.path, prev.get(f.path) ?? "", f.content));
}
