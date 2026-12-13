import { connection } from "next/server";
import { listRunSummaries } from "@/lib/board-read";
import { errorMessage } from "@/lib/util";

/** Recent runs with verification, outcome and files derived from their Board threads. Read-only. */
export async function GET(req: Request) {
  await connection();
  const limit = Math.min(Math.max(Number(new URL(req.url).searchParams.get("limit")) || 12, 1), 25);
  try {
    return Response.json(await listRunSummaries(limit), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ mode: "unknown", runs: [], error: errorMessage(err) }, { status: 502 });
  }
}
