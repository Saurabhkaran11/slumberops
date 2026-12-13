import { connection } from "next/server";
import { BOARD_CHANNEL, boardMode, getBoard } from "@/lib/board";
import { errorMessage, withTimeout } from "@/lib/util";

/** Read-only view of the Board's #backlog queue (latest tasks + their state) for the UI. */
export async function GET() {
  await connection();
  try {
    const page = await withTimeout("board tasks.list", 6000, () =>
      getBoard().tasks.list({ channel: BOARD_CHANNEL, state: "all", latest: true, limit: 12 }),
    );
    const tasks = page.tasks
      .map((t) => {
        const task = (t.message as unknown as { task?: { state?: string } }).task;
        return {
          id: t.message.id,
          text: (t.message.text ?? "").split("\n")[0].replace(/\*\*/g, "").slice(0, 120),
          labels: (t.message as unknown as { labels?: Record<string, string> }).labels ?? {},
          state: task?.state ?? "open",
          replies: t.replies,
          last: (t.last?.text ?? "").slice(0, 160),
        };
      })
      .reverse();
    return Response.json({ mode: boardMode(), channel: BOARD_CHANNEL, tasks }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ mode: boardMode(), channel: BOARD_CHANNEL, tasks: [], error: errorMessage(err) }, { status: 200 });
  }
}
