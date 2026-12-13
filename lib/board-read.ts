import { BOARD_CHANNEL, boardMode, getBoard } from "./board";
import { withTimeout } from "./util";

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

export async function listTasks(limit = 50): Promise<{ mode: string; channel: string; tasks: TaskRow[] }> {
  const page = await withTimeout("board tasks.list", 8000, () =>
    getBoard().tasks.list({ channel: BOARD_CHANNEL, state: "all", latest: true, limit }),
  );
  const tasks = page.tasks
    .map((t) => {
      const m = t.message as unknown as Msg;
      const last = t.last as unknown as Msg | null;
      const labels = m.labels ?? {};
      return {
        id: m.id,
        title: plainText((m.text ?? "").split("\n")[0]).replace(/\s+P[0-3]$/, "").slice(0, 140),
        runId: labels.run ?? null,
        priority: labels.priority ?? null,
        category: labels.category ?? null,
        source: labels.source ?? null,
        state: m.task?.state ?? "open",
        replies: t.replies,
        last: plainText(last?.text ?? "").slice(0, 200),
        createdAt: iso(m.createdAt),
        updatedAt: iso(last?.createdAt ?? m.createdAt),
      };
    })
    .reverse();
  return { mode: boardMode(), channel: BOARD_CHANNEL, tasks };
}

export async function readThread(id: string): Promise<{ root: ThreadEntry & { labels: Record<string, string>; state: string }; replies: ThreadEntry[] }> {
  const view = await withTimeout("board thread", 8000, () => getBoard().thread(id, { limit: 100 }));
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
