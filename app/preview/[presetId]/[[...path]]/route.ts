import { diffFileSets } from "@/lib/diff";
import { applyPatch, getPreset } from "@/lib/presets";

/**
 * Built-in preview: serves a preset's site with the verified patch applied.
 *   /preview/<presetId>               -> patched entry page
 *   /preview/<presetId>/<file>        -> any patched file
 *   ?v=before                         -> the original (buggy) version, for side-by-side
 * Library fixtures (no web UI) render a before/after report instead.
 */

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  md: "text/plain; charset=utf-8",
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(request: Request, ctx: { params: Promise<{ presetId: string; path?: string[] }> }) {
  const { presetId, path } = await ctx.params;
  const preset = getPreset(presetId);
  if (!preset) return new Response("Unknown preset", { status: 404 });
  const before = new URL(request.url).searchParams.get("v") === "before";
  const files = before ? preset.files : applyPatch(preset.files, preset.patchedFiles);

  if (!preset.previewEntry) {
    const diffs = diffFileSets(preset.files, applyPatch(preset.files, preset.patchedFiles));
    const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(preset.title)} — SlumberOps preview</title>
<style>body{font-family:system-ui,sans-serif;background:#0b1020;color:#e5e7eb;margin:0;padding:24px;max-width:900px;margin:auto}
h1{font-size:1.4rem}li{margin:.3rem 0}pre{background:#111833;padding:12px;border-radius:10px;overflow:auto;font-size:12px;line-height:1.5}
.add{color:#86efac}.del{color:#fca5a5}.ok{color:#86efac}</style></head><body>
<h1>${preset.emoji} ${esc(preset.title)}: shipped fix</h1>
<p>Backlog items resolved:</p><ul>${preset.backlogItems.map((i) => `<li class="ok">✓ ${esc(i)}</li>`).join("")}</ul>
${diffs
  .map(
    (d) =>
      `<h2 style="font-size:1rem">${esc(d.path)} <small>+${d.additions} −${d.deletions}</small></h2><pre>${d.diff
        .split("\n")
        .map((l) => `<span class="${l.startsWith("+") ? "add" : l.startsWith("-") ? "del" : ""}">${esc(l)}</span>`)
        .join("\n")}</pre>`,
  )
  .join("")}
</body></html>`;
    return new Response(body, { headers: { "content-type": TYPES.html } });
  }

  const root = preset.previewEntry.slice(0, preset.previewEntry.lastIndexOf("/") + 1);
  const rel = path?.length ? path.join("/") : preset.previewEntry.slice(root.length);
  const file = files.find((f) => f.path === root + rel);
  const base = `/preview/${preset.id}/`;
  const qs = before ? "?v=before" : "";
  if (!file) {
    return new Response(`<!doctype html><html lang="en"><body style="font-family:system-ui;padding:2rem"><h1>404</h1><p>${esc(rel)} does not exist${before ? " (this is the broken original)" : ""}.</p><a href="${base}${qs}">Home</a></body></html>`, {
      status: 404,
      headers: { "content-type": TYPES.html },
    });
  }
  const ext = rel.split(".").pop() ?? "html";
  let content = file.content;
  if (ext === "html") {
    // Keep root-relative links inside this preview.
    content = content.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_m, attr: string, p: string) => `${attr}="${base}${p}${p.endsWith(".html") || p === "" ? qs : ""}"`);
    content = content.replace(/(href|src)="(?!https?:|mailto:|#|\/)([^"]+)"/g, (_m, attr: string, p: string) => `${attr}="${base}${rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/") + 1) : ""}${p}"`);
  }
  return new Response(content, { headers: { "content-type": TYPES[ext] ?? "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
