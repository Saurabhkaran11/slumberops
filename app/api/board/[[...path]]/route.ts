import { getBoard } from "@/lib/board";

// Mounts the board: on Vercel's board this route receives watcher wake-ups (the `backlog`
// watcher starts a SlumberOps run for each new human-posted thread). On the in-process
// board it serves the full board protocol, so `vb --url <origin>/api/board read backlog` works.
export const maxDuration = 800; // Pro maximum; run steps have no timeouts of their own

export async function GET(request: Request) {
  return getBoard().fetch(request);
}

export async function POST(request: Request) {
  return getBoard().fetch(request);
}
