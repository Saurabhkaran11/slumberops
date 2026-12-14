import { runPipeline, runStore } from "@/lib/pipeline";
import type { PipelineEvent, SleighRequest } from "@/lib/types";

// Long enough for live Droid + Sandbox runs; demo runs finish in well under a minute.
export const maxDuration = 800; // Pro maximum; run steps have no timeouts of their own

function originOf(request: Request): string {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  return `${proto}://${host}`;
}

/** POST /api/sleigh -> Server-Sent Events stream of PipelineEvents. */
export async function POST(request: Request) {
  let body: SleighRequest;
  try {
    body = (await request.json()) as SleighRequest;
  } catch {
    return Response.json({ error: "Body must be JSON: { presetId } or { repoUrl?, tasks? }" }, { status: 400 });
  }
  const clean: SleighRequest = {
    presetId: typeof body.presetId === "string" ? body.presetId : undefined,
    repoUrl: typeof body.repoUrl === "string" ? body.repoUrl : undefined,
    tasks: typeof body.tasks === "string" ? body.tasks : undefined,
    fastForward: body.fastForward === true,
  };
  if (!clean.presetId && !clean.repoUrl?.trim() && !clean.tasks?.trim()) {
    return Response.json({ error: "Provide presetId, repoUrl, or tasks" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const origin = originOf(request);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true; // client went away; the run still finishes and is pollable
        }
      };
      const heartbeat = setInterval(() => send(`: keep-alive\n\n`), 10_000);
      send(`retry: 1000\n\n`);
      try {
        await runPipeline({ ...clean, origin }, (e: PipelineEvent) => send(`id: ${e.seq}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
      } finally {
        clearInterval(heartbeat);
        if (!closed) controller.close();
        closed = true;
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}

/** GET /api/sleigh?runId=...&after=N -> polling fallback (same instance only). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const runId = url.searchParams.get("runId");
  if (!runId) return Response.json({ error: "runId required" }, { status: 400 });
  const after = Number(url.searchParams.get("after") ?? -1);
  const events = (runStore.get(runId) ?? []).filter((e) => e.seq > after);
  return Response.json({ runId, events });
}
