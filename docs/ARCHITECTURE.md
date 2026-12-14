# SlumberOps architecture

## High-level design

```
 ┌──────────────── any device (phone / tablet / laptop) ────────────────┐
 │  app/page.tsx: 1-tap presets · custom repo/backlog · Live|Fast toggle │
 │  timeline · live log · triage · before/after checks · diff · preview  │
 └───────────────┬───────────────────────────────▲──────────────────────┘
                 │ POST /api/sleigh              │ SSE (text/event-stream)
                 │ {presetId | repoUrl, tasks}   │ PipelineEvent[]  (+ 1 s polling fallback)
 ┌───────────────▼───────────────────────────────┴──────────────────────┐
 │                 Next.js 16 on Vercel Functions (Node)                 │
 │  lib/pipeline.ts: idempotent state machine, timeouts, fallbacks       │
 │                                                                       │
 │  QUEUED ──► TRIAGED ──► DROID_WORKING ──► SANDBOX_VERIFIED ──► SHIPPED │
 │                                      └──► FALLBACK_VERIFIED ─┘         │
 │      (any state) ──► FAILED                                           │
 └──┬──────────┬──────────────┬─────────────────┬───────────────┬────────┘
    │          │              │                 │               │
    ▼          ▼              ▼                 ▼               ▼
 ┌──────┐ ┌──────────┐ ┌──────────────┐ ┌────────────────┐ ┌──────────────┐
 │ eve  │ │ Vercel   │ │ Factory Droid│ │ Vercel Sandbox │ │ Vercel       │
 │agent │ │ Board    │ │ Workstream   │ │ Firecracker VM │ │ Deployments  │
 │triage│ │ #backlog │ │ Diagnose&Patch│ │ net: deny-all  │ │ preview URL  │
 │ tool │ │ task +   │ │      ∥        │ │ verify before  │ │ (REST v13)   │
 │      │ │ threaded │ │ Verify&Test  │ │ and after patch│ │              │
 │      │ │ audit log│ │              │ │                │ │              │
 └──┬───┘ └────▲─────┘ └──────────────┘ └────────────────┘ └──────────────┘
    │          │ watcher: new human post in #backlog ─► /api/board ─► pipeline
    │          │
    └── eve Board extension can watch/claim #backlog too
 Autopilot: Vercel Cron (vercel.json) ─► /api/autopilot · eve schedule nightly-sweep · Board watcher
```

### Data flow (one run)

1. **Device → `/api/sleigh`.** The device POSTs the request and receives an SSE stream back.
   The Vercel Sandbox VM starts booting immediately, in parallel with steps 2–3.
2. **eve triage.** The pipeline calls the deployed eve agent (`POST /eve/v1/session`, reads the NDJSON
   stream until `turn.settled`). The agent's `triage_backlog` tool returns category, priority, and the
   workstream split. If eve is unset or slow, the same rules run in-process.
3. **Vercel Board.** `tasks.create('backlog', { claim: true, id })` makes the backlog item a claimed,
   durable task. Every state transition is posted as `reply(taskId, { id: runId-state })`, so the
   thread is the audit log and retries never post twice. At the end the run calls `claim.complete()`
   or `claim.fail()`.
4. **Reproduce.** The scenario's `verify.mjs` runs inside the sandbox on the original code. It must
   fail, which proves the bugs are real.
5. **Factory Droid Workstream.** Two Droids run in parallel: *Diagnose & Patch* edits files until
   `node verify.mjs` passes, and *Verify & Test* reviews the change read-only. On a daemon this is a
   real `workstreams.start()`. Otherwise it is two parallel `run()` sessions, or the reviewed
   deterministic patch.
6. **Verify.** The same script runs on the patched files in the same VM. Pass gives
   `SANDBOX_VERIFIED`; a pass in the local isolated runner gives `FALLBACK_VERIFIED`. If a live Droid
   patch fails, the run retries once with the reviewed patch.
7. **Ship.** A Vercel preview deployment of the patched site, or the built-in `/preview/<id>` route.
   Repo runs produce a verified `.patch` bundle.

### Reliability and latency budget

| Step | Budget (timeout) | On timeout / error | Typical (fallback) | Typical (live) |
| --- | --- | --- | --- | --- |
| eve triage | none by default (`EVE_TIMEOUT_MS`) | in-process rules | <5 ms | 3–8 s |
| Board call (each) | none by default (`BOARD_TIMEOUT_MS`) | switch to in-process board | <10 ms | 100–400 ms |
| Sandbox boot (parallel) | none by default (`SANDBOX_CREATE_TIMEOUT_MS`) | local isolated process | 0 | 2–6 s |
| Verify (each pass) | none by default (`VERIFY_TIMEOUT_MS`, SIGKILL when set) | FAILED, with output | 0.1–2.6 s | 0.5–3 s |
| Droid workstream | none by default (`DROID_TIMEOUT_MS`) | reviewed patch | <1 ms | 30–90 s |
| Deploy | none by default (`DEPLOY_TIMEOUT_MS`) | built-in preview route | <5 ms | 2–5 s |
| GitHub fetch | none by default (`GITHUB_TIMEOUT_MS`) | sample codebase | — | 1–3 s |
| **Whole run** | function `maxDuration` 300 s | — | **0.3–4 s** (Fast) · **~8–12 s** (Live, paced) | **20–45 s** without Droid |

These guarantees hold for every run:
- **Nothing blocks forever.** Every external call goes through `withTimeout()`, which uses an
  `AbortSignal` to cancel the underlying work.
- **Idempotent.** The state machine re-enters a state as a no-op, rejects illegal transitions, and
  every Board write carries an idempotency key.
- **Bounded retries.** At most one patch fallback. Timeouts are never retried.
- **Honest labels.** Each event records `mode: live | fallback`, and the verified state shows where
  the code actually ran.
- **Streams survive drops.** Heartbeats every 10 s. If a stream drops, the client polls
  `GET /api/sleigh?runId=&after=` every second.

## Low-level design

### Directory structure

```
app/
  page.tsx                         mobile-first UI (client component)
  layout.tsx, globals.css          night theme
  api/sleigh/route.ts              POST → SSE pipeline stream · GET → polling fallback
  api/board/[[...path]]/route.ts   Vercel Board mount (protocol + watcher wake-ups)
  api/backlog/route.ts             read-only #backlog task feed for the UI
  api/health/route.ts              live/fallback status of every integration + presets
  api/autopilot/route.ts           Vercel Cron target (nightly sweep)
  preview/[presetId]/[[...path]]/route.ts   built-in preview (?v=before for the original)
lib/
  types.ts                         BacklogTask, PipelineEvent, PresetScenario, …
  pipeline.ts                      orchestrator + state machine + run store
  triage.ts                        deterministic triage rules (shared with the eve tool)
  eve.ts                           eve session protocol client (OIDC/bearer auth)
  board.ts                         @vercel/board: task queue, threaded audit, watcher
  droid.ts                         @factory/droid-sdk: workstream / parallel run() / fallback
  sandbox.ts                       @vercel/sandbox verifier + local isolated verifier
  ship.ts                          Vercel deployments API
  repo.ts                          GitHub fetch + scanAndFix codemod (serialized into the sandbox)
  diff.ts                          LCS unified diff
  presets.ts, fixtures/*.ts        3 neglected codebases with real bugs + verify scripts + patches
  util.ts                          withTimeout, retry, ids, env helpers
eve-agent/                         standalone eve project (deploy separately)
  agent/agent.ts                   model config (Vercel AI Gateway)
  agent/instructions.md            "night-shift triage lead" instructions
  agent/tools/triage_backlog.ts    the triage tool
  agent/lib/triage.ts              same rules as lib/triage.ts
  agent/extensions/board.ts        @eve/board: watch/claim #backlog
  agent/schedules/nightly-sweep.ts 1 AM PT → /api/autopilot
  agent/channels/eve.ts            HTTP channel (vercelOidc + localDev auth)
scripts/smoke.mjs                  60-second smoke test
vercel.json                        Vercel Cron: /api/autopilot daily 09:00 UTC
```

### Data models (`lib/types.ts`)

```ts
type PipelineState = "QUEUED" | "TRIAGED" | "DROID_WORKING" | "SANDBOX_VERIFIED" | "FALLBACK_VERIFIED" | "SHIPPED" | "FAILED";

interface BacklogTask {
  id: string; runId: string; title: string; description: string;
  category: "seo-links" | "accessibility" | "api-resilience" | "chore";
  priority: "P0" | "P1" | "P2";
  source: { kind: "preset"; presetId: string } | { kind: "custom"; repoUrl?: string };
  subtasks: WorkstreamSubtask[];   // diagnose-patch ∥ verify-test
  state: PipelineState; boardThreadId?: string; createdAt: string;
}

interface PipelineEvent {
  seq: number; runId: string; at: string; t: number;      // t = ms since run start
  type: "run.started" | "state.changed" | "log" | "triage.result" | "board.synced" | "droid.output"
      | "verification.result" | "diff" | "shipped" | "run.completed" | "run.failed";
  state?: PipelineState; mode?: "live" | "fallback";
  service?: "eve" | "board" | "factory-droid" | "vercel-sandbox" | "vercel-deploy" | "slumberops";
  message: string; data?: unknown;
}

interface PresetScenario {
  id: string; title: string; emoji: string; tagline: string;
  category: TaskCategory; priority: TaskPriority; backlogItems: string[];
  files: FixtureFile[];          // the neglected codebase (bugs included)
  patchedFiles: FixtureFile[];   // reviewed deterministic patch
  verifyScript: string;          // node ESM; prints __RESULT__{json}; exit 0 = all pass
  previewEntry: string | null;
}
```

### State machine

| From | Allowed next |
| --- | --- |
| QUEUED | TRIAGED, FAILED |
| TRIAGED | DROID_WORKING, FAILED |
| DROID_WORKING | SANDBOX_VERIFIED, FALLBACK_VERIFIED, FAILED |
| SANDBOX_VERIFIED / FALLBACK_VERIFIED | SHIPPED, FAILED |
| SHIPPED, FAILED | terminal |

### Presets (all real, deterministic)

| Preset | Bugs in fixture | Checks (`verify.mjs`) |
| --- | --- | --- |
| 🔗 Broken Links & SEO | 4 dead internal links, no `<title>`, missing meta descriptions, unsafe `target=_blank` | crawl + resolve every href/src, title, meta, rel=noopener |
| ♿ Accessibility | 2.54:1 grey text, 1.67:1 CTA, unnamed icon button, missing alt/lang/label | WCAG contrast math, alt, accessible name, labels, lang |
| 🛟 API resilience | no retry, no timeout, 404 swallowed, unencoded id | fault injection: 503×2 then 200, hung upstream, 404, `a/b?c` id |

### APIs

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/sleigh` | POST | `{presetId}` or `{repoUrl?, tasks?}`, `fastForward?` → SSE `PipelineEvent`s |
| `/api/sleigh?runId=&after=` | GET | polling fallback |
| `/api/health` | GET | integration modes + preset summaries |
| `/api/backlog` | GET | latest Board tasks in `#backlog` |
| `/api/board/*` | GET/POST | Board protocol + watcher wake route |
| `/api/autopilot` | GET | cron sweep (Bearer `CRON_SECRET`) |
| `/preview/<preset>[/file][?v=before]` | GET | built-in preview |
