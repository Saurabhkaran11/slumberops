#!/usr/bin/env node
// 60-second smoke test: health + every preset end-to-end + preview + polling fallback.
// Usage: npm run smoke                 (against http://localhost:3000)
//        BASE_URL=https://your.app npm run smoke
//        FAST=0 npm run smoke          (Live mode: real sponsor services where configured)
const base = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const fastForward = process.env.FAST !== "0";
let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "✅" : "❌"} ${label}${extra ? `  ${extra}` : ""}`);
  if (!cond) failures++;
};

const health = await fetch(`${base}/api/health`).then((r) => r.json());
ok(health.ok, "GET /api/health");
for (const [name, s] of Object.entries(health.status)) console.log(`   ${name.padEnd(8)} ${s.mode.padEnd(18)} ${s.detail}`);

for (const preset of health.presets) {
  const started = Date.now();
  const res = await fetch(`${base}/api/sleigh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ presetId: preset.id, fastForward }),
    signal: AbortSignal.timeout(280_000),
  });
  const text = await res.text();
  const events = text.split("\n").filter((l) => l.startsWith("data: ")).map((l) => JSON.parse(l.slice(6)));
  const states = events.filter((e) => e.type === "state.changed").map((e) => e.state);
  const before = events.find((e) => e.type === "verification.result" && e.data.phase === "before");
  const after = events.filter((e) => e.type === "verification.result" && e.data.phase === "after").at(-1);
  const done = events.find((e) => e.type === "run.completed");
  ok(!!done, `${preset.emoji} ${preset.id} reached SHIPPED`, `${((Date.now() - started) / 1000).toFixed(1)}s · ${states.join(" → ")}`);
  ok(before && !before.data.passed, `   bugs reproduced before patch`, before ? `${before.data.checks.filter((c) => !c.pass).length} failing` : "");
  ok(after && after.data.passed, `   all checks pass after patch`, after ? `${after.data.runtime}` : "");
  if (done) {
    const preview = await fetch(done.data.previewUrl.startsWith(base) ? done.data.previewUrl : `${base}/preview/${preset.id}`);
    ok(preview.ok, `   preview responds`, done.data.previewUrl);
    const poll = await fetch(`${base}/api/sleigh?runId=${done.runId}`).then((r) => r.json());
    ok(Array.isArray(poll.events), `   polling fallback`, `${poll.events.length} events stored`);
  }
}

const board = await fetch(`${base}/api/backlog`).then((r) => r.json());
ok(Array.isArray(board.tasks), "GET /api/backlog (Board queue)", `${board.tasks.length} task(s) on ${board.mode}`);

const bad = await fetch(`${base}/api/sleigh`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
ok(bad.status === 400, "rejects empty requests with 400");

console.log(failures ? `\n${failures} check(s) failed` : "\nAll smoke checks passed. Sleep soundly. 🌙");
process.exit(failures ? 1 : 0);
