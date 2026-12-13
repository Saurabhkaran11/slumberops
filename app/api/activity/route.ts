import { connection } from "next/server";
import { listTasks, readThread } from "@/lib/board-read";
import { errorMessage } from "@/lib/util";

/** Chronological feed built from the latest Board task threads (newest first). */
export async function GET() {
  await connection();
  try {
    const { tasks, mode } = await listTasks(10);
    const threads = await Promise.allSettled(tasks.slice(0, 10).map((t) => readThread(t.id).then((th) => ({ t, th }))));
    const events = threads
      .flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
      .flatMap(({ t, th }) => [
        { id: th.root.id, taskId: t.id, runId: t.runId, task: t.title, text: "Task filed on the board", kind: "task", createdAt: th.root.createdAt },
        ...th.replies.map((r) => ({ id: r.id, taskId: t.id, runId: t.runId, task: t.title, text: r.text, kind: classify(r.text), createdAt: r.createdAt })),
      ])
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return Response.json({ mode, events }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ mode: "unknown", events: [], error: errorMessage(err) });
  }
}

function classify(text: string): string {
  if (/^FAILED|failed|error/i.test(text)) return "failure";
  if (/^SHIPPED|Shipped|Preview:/i.test(text)) return "deployment";
  if (/VERIFIED|checks pass|Reproduced/i.test(text)) return "verification";
  if (/DROID_WORKING|Droid|Workstream/i.test(text)) return "agent";
  if (/TRIAGED|eve/i.test(text)) return "triage";
  return "update";
}
