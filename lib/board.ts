import { board, type Board, type ClaimedTask, type Watcher } from "@vercel/board";
import { local } from "@vercel/board/backend-local";
import type { BacklogTask, PipelineState } from "./types";
import { errorMessage, envInt, withTimeout } from "./util";

/**
 * Vercel Board is the durable task queue + audit log.
 *
 * BOARD_MODE=vercel  -> your team's board in Vercel's API (OIDC on Vercel, `vercel login` locally).
 * anything else      -> an in-process board (`local({ memory: true })`): same protocol, zero setup.
 *
 * Every backlog run becomes a Board *task* in the `backlog` channel, claimed by SlumberOps.
 * Each state transition is a threaded reply with an idempotency key, so retries never double-post.
 */

export const BOARD_CHANNEL = process.env.BOARD_CHANNEL || "backlog";
export const BOARD_PROFILE = "slumberops";

export type BoardMode = "vercel" | "local-memory";

export function boardMode(): BoardMode {
  return process.env.BOARD_MODE === "vercel" ? "vercel" : "local-memory";
}

/**
 * Watcher: a person (or Slack/GitHub via Board sync) posting a new thread in `backlog`
 * kicks off a SlumberOps run whose updates land in that same thread.
 */
const backlogWatcher: Watcher = {
  tail: BOARD_CHANNEL,
  run: async ({ event }) => {
    const e = event as unknown as {
      type?: string;
      message?: { id?: string; re?: string | null; text?: string; by?: unknown; task?: unknown } | null;
    };
    const msg = e.message;
    if (e.type !== "message.posted" || !msg || msg.re !== null || !msg.id || !msg.text) return;
    if (msg.task) return; // tasks are SlumberOps' own queue entries
    if (JSON.stringify(msg.by ?? "").includes(BOARD_PROFILE)) return; // never wake on our own posts
    const { runFromBoardThread } = await import("./pipeline");
    await runFromBoardThread(msg.id, msg.text);
  },
};

const globalForBoard = globalThis as unknown as { __slumberBoards?: Partial<Record<BoardMode, Board>> };

export function getBoard(mode: BoardMode = boardMode()): Board {
  const cache = (globalForBoard.__slumberBoards ??= {});
  if (!cache[mode]) {
    cache[mode] =
      mode === "vercel"
        ? board({ watch: { backlog: backlogWatcher } })
        : board({ backend: local({ memory: true }), watch: { backlog: backlogWatcher } });
  }
  return cache[mode]!;
}

type Log = (message: string, mode: "live" | "fallback") => void;

/** One run's footprint on the Board. Degrades from Vercel's board to the in-process board on failure. */
export class BoardRun {
  private mode: BoardMode;
  private claim: ClaimedTask | undefined;
  private replyTarget: string | undefined;
  readonly timeoutMs = envInt("BOARD_TIMEOUT_MS", 6000);

  constructor(
    private readonly runId: string,
    private readonly log: Log,
    /** When the run was started by a person's Board thread, reply there as well. */
    private readonly originThreadId?: string,
  ) {
    this.mode = boardMode();
  }

  get currentMode(): BoardMode {
    return this.mode;
  }

  private handle(): Board {
    return getBoard(this.mode).as(BOARD_PROFILE);
  }

  private async attempt<T>(label: string, op: (b: Board) => Promise<T>): Promise<T | undefined> {
    try {
      return await withTimeout(`board ${label}`, this.timeoutMs, () => op(this.handle()));
    } catch (err) {
      if (this.mode === "vercel") {
        this.log(`Vercel Board ${label} failed (${errorMessage(err)}); continuing on the in-process board`, "fallback");
        this.mode = "local-memory";
        return undefined;
      }
      this.log(`Board ${label} failed: ${errorMessage(err)}`, "fallback");
      return undefined;
    }
  }

  /** Enqueue the backlog item as a claimed Board task. Returns the task/thread id. */
  async enqueue(task: BacklogTask): Promise<string | undefined> {
    const text = [
      `**${task.title}** \`${task.priority}\``,
      task.description,
      `run: \`${this.runId}\``,
    ].join("\n\n");
    const source = task.source.kind === "preset" ? `example:${task.source.presetId}` : task.source.repoUrl ? task.source.repoUrl.replace(/^https?:\/\/github\.com\//, "") : "text";
    const labels = { run: this.runId, category: task.category, priority: task.priority, source };
    const create = (b: Board) =>
      b.tasks.create(BOARD_CHANNEL, { text, labels, id: `${this.runId}-task`, claim: true, lease: 600 });

    let created = await this.attempt("enqueue", create);
    if (!created && this.mode === "local-memory" && boardMode() === "vercel") {
      created = await this.attempt("enqueue", create); // retry once on the fallback board
    }
    if (!created) return undefined;
    this.claim = created.claim;
    this.replyTarget = created.task.id;
    return created.task.id;
  }

  /** Threaded, idempotent status update for a state transition or milestone. */
  async update(state: PipelineState | "NOTE", text: string, key: string): Promise<void> {
    const target = this.replyTarget;
    const id = `${this.runId}-${key}`;
    if (target) {
      await this.attempt(`reply ${key}`, (b) => b.reply(target, { text: `\`${state}\` ${text}`, id }));
    }
    const origin = this.originThreadId;
    if (origin && origin !== target) {
      await this.attempt(`origin reply ${key}`, (b) => b.reply(origin, { text: `\`${state}\` ${text}`, id: `${id}-origin` }));
    }
  }

  async finish(ok: boolean, summary: string): Promise<void> {
    const claim = this.claim;
    if (!claim) return;
    const result = summary.slice(0, 900);
    await this.attempt(ok ? "complete" : "fail", () => (ok ? claim.complete(result) : claim.fail(result)));
  }
}
