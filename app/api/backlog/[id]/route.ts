import { connection } from "next/server";
import { readThread } from "@/lib/board-read";
import { errorMessage } from "@/lib/util";

/** One Board task thread: the task and every status update posted to it. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  if (!/^[\w:.-]{1,120}$/.test(id)) return Response.json({ error: "Invalid task id" }, { status: 400 });
  try {
    return Response.json(await readThread(id), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ error: errorMessage(err) }, { status: 404 });
  }
}
