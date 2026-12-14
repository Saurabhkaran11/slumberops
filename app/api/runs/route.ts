import { connection } from "next/server";
import { listRunSummaries } from "@/lib/board-read";
import { errorMessage } from "@/lib/util";

/** Recent runs with verification, outcome and files derived from their Board threads. Read-only. */
export async function GET(req: Request) {
  await connection();
  const limit = Math.max(0, Number(new URL(req.url).searchParams.get("limit")) || 0) || undefined; // no limit param = every run
  try {
    return Response.json(await listRunSummaries(limit), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ mode: "unknown", runs: [], error: errorMessage(err) }, { status: 502 });
  }
}
