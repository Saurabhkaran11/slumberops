import { connection } from "next/server";
import { BOARD_CHANNEL, boardMode } from "@/lib/board";
import { listTasks } from "@/lib/board-read";
import { errorMessage } from "@/lib/util";

/** Read-only view of the Board's backlog queue (latest tasks + their state) for the UI. */
export async function GET(req: Request) {
  await connection();
  const limit = Math.min(50, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 50));
  try {
    return Response.json(await listTasks(limit), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ mode: boardMode(), channel: BOARD_CHANNEL, tasks: [], error: errorMessage(err) });
  }
}
