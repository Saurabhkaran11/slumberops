import { BOARD_CHANNEL, boardMode, getBoard } from "./board";
import { envInt, withTimeout } from "./util";

/** Read-side views of the Board used by the dashboard. Shapes only; no writes. */
export type TaskRow = {
  id: string;
  title: string;
  runId: string | null;
  priority: string | null;
  category: string | null;
  source: string | null;
  state: string;
  replies: number;
  last: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ThreadEntry = { id: string; text: string; createdAt: string | null; author: string | null };

type Msg = {
  id: string;
  text?: string;
  labels?: Record<string, string>;
  task?: { state?: string };
  createdAt?: string | Date;
  author?: { handle?: string; name?: string } | null;
  actor?: { handle?: string; name?: string } | null;
};

const iso = (d?: string | Date) => (d ? new Date(d).toISOString() : null);
export const plainText = (t: string) => t.replace(/\*\*/g, "").replace(/`/g, "").trim();

/** Every task on the board, newest first. With `limit`, only the latest that many. */
export async function listTasks(limit?: number): Promise<{ mode: string; channel: string; tasks: TaskRow[] }> {
  type Page = Awaited<ReturnType<ReturnType<typeof getBoard>["tasks"]["list"]>>;
  const read = (q: Parameters<ReturnType<typeof getBoard>["tasks"]["list"]>[0]) =>
    withTimeout("board tasks.list", envInt("BOARD_TIMEOUT_MS", 0), () => getBoard().tasks.list(q));
  let raw: Page["tasks"] = [];
  if (limit) {
    raw = (await read({ channel: BOARD_CHANNEL, state: "all", latest: true, limit })).tasks;
  } else {
    // Oldest first, 500 per page (the board's maximum), until a short page.
    let after: string | undefined;
    for (;;) {
      const page = await read({ channel: BOARD_CHANNEL, state: "all", limit: 500, ...(after ? { after } : {}) });
      raw = raw.concat(page.tasks);
      const next = (page as { cursor?: string }).cursor;
      if (page.tasks.length < 500 || !next || next === after) break;
      after = next;
    }
  }
  const tasks = raw
    .map((t) => {
      const m = t.message as unknown as Msg;
      const last = t.last as unknown as Msg | null;
      const labels = m.labels ?? {};
      return {
        id: m.id,
        title: plainText((m.text ?? "").split("\n")[0]).replace(/\s+P[0-3]$/, ""),
        runId: labels.run ?? null,
        priority: labels.priority ?? null,
        category: labels.category ?? null,
        source: labels.source ?? null,
        state: m.task?.state ?? "open",
        replies: t.replies,
        last: plainText(last?.text ?? ""),
        createdAt: iso(m.createdAt),
        updatedAt: iso(last?.createdAt ?? m.createdAt),
      };
    })
    .reverse();
  return { mode: boardMode(), channel: BOARD_CHANNEL, tasks };
}

export async function readThread(id: string): Promise<{ root: ThreadEntry & { labels: Record<string, string>; state: string }; replies: ThreadEntry[] }> {
  const view = await withTimeout("board thread", envInt("BOARD_TIMEOUT_MS", 0), () => getBoard().thread(id, { limit: 500 }));
  const toEntry = (m: Msg): ThreadEntry => ({
    id: m.id,
    text: plainText(m.text ?? ""),
    createdAt: iso(m.createdAt),
    author: m.author?.name ?? m.author?.handle ?? m.actor?.handle ?? null,
  });
  const root = view.message as unknown as Msg;
  return {
    root: { ...toEntry(root), labels: root.labels ?? {}, state: root.task?.state ?? "open" },
    replies: (view.replies as unknown as Msg[]).map(toEntry),
  };
}

/* ── Run summaries ─────────────────────────────────────────────────────────
   Derived only from what the Board recorded. Anything not recorded stays null so the UI can say
   "not recorded" instead of guessing. */
export type OutcomeKind = "vercel-deployment" | "built-in-preview" | "patch" | "repository-link";
export type RunSummary = TaskRow & {
  repo: string | null;
  branch: string | null;
  verification: { runtime: "vercel-sandbox" | "local"; passed: number; total: number; failingBefore: number | null } | null;
  outcome: { kind: OutcomeKind; url: string } | null;
  filesChanged: number | null;
  lines: { added: number; removed: number } | null;
  providers: { eve: string | null; droid: string | null } | null;
  failure: string | null;
  durationMs: number | null;
};

/** Classify a URL honestly: GitHub is a repository, slumberops-previews-* is a Vercel deployment, /preview/ is the app's built-in preview. */
export function classifyUrl(url: string): OutcomeKind | "pull-request" | "commit" | "other" {
  try {
    const u = new URL(url);
    if (u.hostname === "github.com") {
      if (/\/pull\/\d+/.test(u.pathname)) return "pull-request";
      if (/\/commit\/[0-9a-f]{7,}/.test(u.pathname)) return "commit";
      return "repository-link";
    }
    if (u.pathname.startsWith("/preview/")) return "built-in-preview";
    if (u.hostname.endsWith(".vercel.app")) return "vercel-deployment";
  } catch {
    /* not a URL */
  }
  return "other";
}

function summarize(row: TaskRow, replies: ThreadEntry[]): RunSummary {
  const texts = replies.map((r) => r.text);
  const find = (re: RegExp) => texts.map((t) => t.match(re)).find(Boolean) ?? null;
  const kv: Record<string, string> = {};
  const note = texts.find((t) => t.startsWith("NOTE Run summary:"));
  if (note) for (const part of note.replace("NOTE Run summary:", "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k) kv[k.trim()] = v.join("=").trim();
  }
  const ver = find(/^(SANDBOX|FALLBACK)_VERIFIED (\d+)\/(\d+) checks pass.*?\(before: (\d+) failing\)/);
  const shipped = texts.find((t) => t.startsWith("SHIPPED "));
  const url = shipped?.match(/https?:\/\/\S+/)?.[0].replace(/[).,]+$/, "") ?? null;
  let outcome: RunSummary["outcome"] = null;
  if (url) {
    const k = kv.outcome === "patch-bundle" || /Patch ready/.test(shipped ?? "") ? "patch" : classifyUrl(url);
    outcome = { kind: k === "pull-request" || k === "commit" || k === "other" ? "repository-link" : k, url };
  }
  const failed = texts.find((t) => t.startsWith("FAILED "));
  const lines = kv.lines?.match(/\+(\d+)\/-(\d+)/);
  const repoFromSource = row.source && !row.source.startsWith("example:") && row.source !== "text" ? row.source : null;
  const repoFromUrl = outcome?.kind === "repository-link" || outcome?.kind === "patch" ? outcome.url.replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "") : null;
  const start = row.createdAt ? Date.parse(row.createdAt) : NaN;
  const end = row.state === "completed" || row.state === "failed" ? Date.parse(row.updatedAt ?? "") : NaN;
  return {
    ...row,
    repo: kv.repo ?? repoFromSource ?? repoFromUrl,
    branch: kv.branch && kv.branch !== "unknown" ? kv.branch : null,
    verification: ver
      ? { runtime: ver[1] === "SANDBOX" ? "vercel-sandbox" : "local", passed: Number(ver[2]), total: Number(ver[3]), failingBefore: Number(ver[4]) }
      : null,
    outcome,
    filesChanged: kv.files ? Number(kv.files) : null,
    lines: lines ? { added: Number(lines[1]), removed: Number(lines[2]) } : null,
    providers: note ? { eve: kv.eve ?? null, droid: kv.droid ?? null } : null,
    failure: failed ? failed.replace(/^FAILED\s+/, "") : null,
    durationMs: Number.isFinite(start) && Number.isFinite(end) && end >= start ? end - start : null,
  };
}

export async function listRunSummaries(limit?: number): Promise<{ mode: string; runs: RunSummary[] }> {
  const { mode, tasks } = await listTasks(limit);
  const runs = await Promise.all(
    tasks.map(async (t) => {
      try {
        const th = await readThread(t.id);
        return summarize(t, th.replies);
      } catch {
        return summarize(t, []);
      }
    }),
  );
  return { mode, runs };
}
