import { triage, type TriageResult } from "./triage";
import { errorMessage, envInt, withTimeout } from "./util";

/**
 * Triage through the deployed eve agent (eve-agent/) when EVE_AGENT_URL is set,
 * using eve's public session protocol: POST /eve/v1/session, then read the NDJSON stream.
 * Falls back to the identical in-process rules on any error or timeout.
 */

export interface EveTriageOutcome {
  result: TriageResult;
  mode: "live" | "fallback";
  detail: string;
  sessionId?: string;
}

async function eveHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (process.env.EVE_AGENT_TOKEN) {
    headers.authorization = `Bearer ${process.env.EVE_AGENT_TOKEN}`;
  } else if (process.env.VERCEL === "1" || process.env.VERCEL_OIDC_TOKEN) {
    // The eve channel's vercelOidc() auth accepts this deployment's OIDC token.
    const { getVercelOidcToken } = await import("@vercel/oidc");
    const token = await getVercelOidcToken().catch(() => undefined);
    if (token) {
      headers.authorization = `Bearer ${token}`;
      // Lets Vercel Deployment Protection admit us when this project is a Trusted Source of the eve project.
      headers["x-vercel-trusted-oidc-idp-token"] = token;
    }
  }
  if (process.env.EVE_PROTECTION_BYPASS) headers["x-vercel-protection-bypass"] = process.env.EVE_PROTECTION_BYPASS;
  return headers;
}

/** Collect streamed assistant text until the first turn settles. */
async function readTurnText(body: ReadableStream<Uint8Array>, signal: AbortSignal): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  signal.addEventListener("abort", () => void reader.cancel().catch(() => undefined));
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      let record: unknown;
      try {
        record = JSON.parse(line);
      } catch {
        continue;
      }
      const r = record as {
        progress?: { type?: string; data?: { delta?: string } };
        facts?: Array<{ type?: string; data?: { outcome?: string } }>;
      };
      if (r.progress?.type === "content.delta" && typeof r.progress.data?.delta === "string") {
        text += r.progress.data.delta;
      }
      const settled = r.facts?.find((f) => f.type === "turn.settled");
      if (settled) {
        await reader.cancel().catch(() => undefined);
        if (settled.data?.outcome && settled.data.outcome !== "completed") {
          throw new Error(`eve turn ended: ${settled.data.outcome}`);
        }
        return text;
      }
    }
  }
  return text;
}

function parseTriageJson(text: string, fallback: TriageResult): TriageResult {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("eve reply had no JSON object");
  const parsed = JSON.parse(text.slice(start, end + 1)) as Partial<TriageResult>;
  const categories = ["seo-links", "accessibility", "api-resilience", "security", "correctness", "chore"] as const;
  const priorities = ["P0", "P1", "P2"] as const;
  return {
    ...fallback,
    title: typeof parsed.title === "string" && parsed.title ? parsed.title : fallback.title,
    category: categories.includes(parsed.category as never) ? (parsed.category as TriageResult["category"]) : fallback.category,
    priority: priorities.includes(parsed.priority as never) ? (parsed.priority as TriageResult["priority"]) : fallback.priority,
    rationale: typeof parsed.rationale === "string" ? parsed.rationale : fallback.rationale,
    confidence: typeof parsed.confidence === "number" ? parsed.confidence : fallback.confidence,
  };
}

export async function triageWithEve(input: { text: string; repoUrl?: string }, allowRemote: boolean): Promise<EveTriageOutcome> {
  const local = triage(input);
  const base = process.env.EVE_AGENT_URL?.replace(/\/$/, "");
  if (!base || !allowRemote) {
    return { result: local, mode: "fallback", detail: base ? "fast-forward: in-process eve rules" : "EVE_AGENT_URL not set: in-process eve rules" };
  }
  try {
    return await withTimeout("eve triage", envInt("EVE_TIMEOUT_MS", 15000), async (signal) => {
      const message = [
        "Triage this backlog with your triage_backlog tool, then answer with ONLY the tool's JSON.",
        input.repoUrl ? `Repository: ${input.repoUrl}` : "",
        "Backlog:",
        input.text,
      ]
        .filter(Boolean)
        .join("\n");
      const created = await fetch(`${base}/eve/v1/session`, {
        method: "POST",
        headers: await eveHeaders(),
        body: JSON.stringify({ message }),
        signal,
      });
      if (!created.ok) throw new Error(`eve session create HTTP ${created.status}`);
      const { sessionId } = (await created.json()) as { sessionId: string };
      const stream = await fetch(`${base}/eve/v1/session/${sessionId}/stream`, { headers: await eveHeaders(), signal });
      if (!stream.ok || !stream.body) throw new Error(`eve stream HTTP ${stream.status}`);
      const text = await readTurnText(stream.body, signal);
      return { result: parseTriageJson(text, local), mode: "live" as const, detail: `eve session ${sessionId}`, sessionId };
    });
  } catch (err) {
    return { result: local, mode: "fallback", detail: `eve unavailable (${errorMessage(err)}): in-process eve rules` };
  }
}
