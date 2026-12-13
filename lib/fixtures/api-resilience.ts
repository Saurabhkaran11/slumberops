import type { PresetScenario } from "../types";

const clientBefore = `// Billing API client. Pages on-call ~3x/week: upstream blips crash the invoice page,
// and when the upstream hangs our serverless function hangs with it.
export async function getInvoice(id, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl("https://billing.example.com/invoices/" + id);
  return res.json();
}
`;

const clientAfter = `// Billing API client with bounded retries, per-attempt timeouts and typed errors.
export class HttpError extends Error {
  constructor(status, url) {
    super("HTTP " + status + " for " + url);
    this.name = "HttpError";
    this.status = status;
  }
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getInvoice(
  id,
  { fetchImpl = fetch, retries = 3, timeoutMs = 1000, backoffMs = 50 } = {}
) {
  const url = "https://billing.example.com/invoices/" + encodeURIComponent(id);
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("timeout after " + timeoutMs + "ms")), timeoutMs);
    try {
      const res = await fetchImpl(url, { signal: controller.signal });
      if (res.ok) return await res.json();
      lastError = new HttpError(res.status, url);
      if (!RETRYABLE.has(res.status)) throw lastError;
    } catch (err) {
      if (err instanceof HttpError && !RETRYABLE.has(err.status)) throw err;
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await sleep(backoffMs * 2 ** attempt);
  }
  throw lastError;
}
`;

const readme = `# billing-client

Neglected for 9 months. On-call runbook says "just redeploy".
Run the resilience suite with: node verify.mjs
`;

const verifyScript = `import { getInvoice } from "./billing/client.mjs";

const checks = [];
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status) => ({ ok: false, status, json: async () => ({ error: status }) });
const withDeadline = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("test deadline " + ms + "ms exceeded")), ms))]);

async function check(name, fn) {
  const started = Date.now();
  try {
    const detail = await withDeadline(fn(), 2500);
    checks.push({ name, pass: true, detail: detail + " (" + (Date.now() - started) + "ms)" });
  } catch (e) {
    checks.push({ name, pass: false, detail: String(e && e.message ? e.message : e) });
  }
}

await check("Recovers from transient 503s (retry)", async () => {
  let calls = 0;
  const fetchImpl = async () => (++calls <= 2 ? fail(503) : ok({ id: "inv_1", total: 42 }));
  const inv = await getInvoice("inv_1", { fetchImpl });
  if (!inv || inv.total !== 42) throw new Error("got " + JSON.stringify(inv) + " after " + calls + " call(s)");
  return "succeeded after " + calls + " attempts";
});

await check("Hung upstream is cut off (timeout)", async () => {
  const fetchImpl = (_url, opts = {}) => new Promise((_, rej) => {
    if (opts.signal) opts.signal.addEventListener("abort", () => rej(opts.signal.reason || new Error("aborted")));
  });
  const started = Date.now();
  try { await getInvoice("inv_2", { fetchImpl, retries: 0 }); } catch (e) {
    const took = Date.now() - started;
    if (took > 1500) throw new Error("gave up only after " + took + "ms");
    return "aborted after " + took + "ms";
  }
  throw new Error("resolved a request that never answered");
});

await check("4xx surfaces a typed error, no retry storm", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return fail(404); };
  try { await getInvoice("missing", { fetchImpl }); } catch (e) {
    if (calls !== 1) throw new Error("retried a 404 " + calls + " times");
    if (e.status !== 404) throw new Error("error lacks status: " + e.message);
    return "1 call, HttpError 404";
  }
  throw new Error("404 was swallowed and returned as data");
});

await check("Invoice id is URL-encoded", async () => {
  let seen = "";
  const fetchImpl = async (url) => { seen = url; return ok({}); };
  await getInvoice("a/b?c", { fetchImpl });
  if (!seen.endsWith("a%2Fb%3Fc")) throw new Error("requested " + seen);
  return "requested " + seen.split("/").pop();
});

const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;

export const apiResilience: PresetScenario = {
  id: "api-resilience",
  title: "API Error Resilience",
  emoji: "🛟",
  tagline: "No retries, no timeouts, 404s swallowed as data",
  category: "api-resilience",
  priority: "P0",
  backlogItems: [
    "Invoice page crashes when billing API returns a 503 blip",
    "Serverless function hangs until platform timeout when billing upstream hangs",
    "404s from billing are returned as JSON data instead of an error",
    "Invoice ids with slashes break the request URL",
  ],
  files: [
    { path: "billing/client.mjs", content: clientBefore },
    { path: "README.md", content: readme },
  ],
  patchedFiles: [{ path: "billing/client.mjs", content: clientAfter }],
  verifyScript,
  previewEntry: null,
};
