# SlumberOps setup: every tool and API key

SlumberOps runs with **zero keys**: every sponsor integration has a real local fallback, and the UI
chips show **live** (green) or **fallback** (amber) for each one. Add keys in the order below to turn
each chip green: **A** (credits) → **B** (deploy from GitHub) → sections 0–8 (details per integration). After each step, check `GET /api/health`: it reports the mode of every integration.

> Never commit `.env.local`. Put production values in **Vercel → Project → Settings → Environment Variables**.

---

## A. Claim hackathon credits and accounts (do this first, ≈10 min)

Source: the official builder guide, https://sleigh-backlog-deck.vercel.app/guide. Follow it in this order.

### A1. Vercel credits → https://credits.vercel.sh/
1. Sign in with Vercel (GitHub login works) and pick **one team you can deploy to**. Use that same
   team for everything below: SlumberOps, the eve agent, AI Gateway, Sandbox and Board.
2. Redeem each code **separately** on that team:

   | Code | What you get |
   | --- | --- |
   | `FACTORY-BUILD` | $50 of **AI Gateway** credits (pays for Factory Droid and eve model calls) |
   | `FACTORY-BUILD-PRO` | Vercel **Pro trial** (longer Sandbox sessions, 300 s functions) |

3. Check the credit balance and trial terms on the team. Eligibility and availability apply.

### A2. Factory credits → voucher form
1. Fill in the Factory credits form:
   https://docs.google.com/forms/d/e/1FAIpQLSeGrWBCrzIOqP7xCAkZ7xBcWLSb1Z8Hg-pJuXVJRmV-oA7Nng/viewform
2. Check your email for the Factory voucher. It's one per email address, while supplies last.

### A3. Join the hackathon (every teammate)
- Each teammate signs in and joins at https://community.vercel.com/hackathons/sleigh-the-backlog/rules
- Choose **one** person to submit. Luma (https://luma.com/sleigh) only handles venue check-in.

### A4. Connect Factory to Vercel AI Gateway (no API key needed)
This spends your Vercel team's AI Gateway credits from Factory. The Factory Free plan supports it.
1. Open https://app.factory.ai/ (or the desktop app). Start the Free plan if you're new.
   - New account: on the *Connect a subscription* prompt, choose **Vercel AI Gateway**.
   - Existing account: go to **Settings → BYOK**.
2. **Sign in with Vercel**. Under *Authorize at least one team*, click **Authorize** next to the team
   you credited (or **Authorize with SSO**), then **Allow Access**.
3. Back in Factory, under *Choose your Vercel AI Gateway team*, pick the **same team** and click **Save**.
4. Test it: start a session with a Gateway model and send
   `Without using tools or editing files, reply with just the words "Sleigh ready".`
   Then confirm the request in **Vercel → your team → AI Gateway → Logs** (it can take up to 90 s).

### A5. Droid CLI (optional, for local Droid runs)
```bash
# install: https://docs.factory.com/droid-cli/quickstart
cd slumberops && droid
# in the session: /login (same Factory account) → /model → Custom Models → "Vercel AI Gateway"
```
If no team, model or log shows up: re-check **Settings → BYOK**, reopen `/model` after logging in,
wait 90 s and clear the log filters. Then check the team's credit balance and budgets
(https://vercel.com/docs/ai-gateway/observability-and-spend/budgets).

> **SlumberOps' server-side Droid integration needs `FACTORY_API_KEY`** (step 3 below). The guide is
> explicit that the app's Gateway connection does **not** supply an SDK key: create one per the Droid
> SDK docs (https://docs.factory.com/sdk/typescript) and confirm SDK billing separately. Keep it
> server-side only: never in code, recordings or client bundles.

### A6. Vercel CLI + Board check
```bash
npm i -g vercel@latest
vercel login                 # choose "Continue with GitHub" if that's how you signed up
vercel board whoami          # confirms Board access and team (Board is experimental)
```

---

## B. Deploy to Vercel from GitHub (the path we used, ≈10 min)

You need two Vercel projects from the **same repo**, both on the team where you redeemed `FACTORY-BUILD`.

| Project | Root Directory | What it is | Env template |
| --- | --- | --- | --- |
| `slumberops` | `./` (default, Next.js) | the app + APIs | [`deploy/slumberops.env.example`](deploy/slumberops.env.example) |
| `eve-agent` | `eve-agent` | the eve triage agent | [`deploy/eve-agent.env.example`](deploy/eve-agent.env.example) |

### B1. Import the app
1. On vercel.com, **Continue with GitHub**, then **Add New → Project → Import** `slumberops`. If the repo
   is private and not listed, use **Adjust GitHub App Permissions** to grant Vercel access.
2. Keep the defaults and click **Deploy**. It works with zero env vars, and Vercel Sandbox is live
   automatically through the deployment's OIDC token.

### B2. Import the eve agent
1. **Add New → Project → Import** the same repo again, and set **Root Directory = `eve-agent`**.
2. Deploy. Its URL looks like `https://eve-agent-<team-slug>.vercel.app`.

### B3. Environment variables (import a file)
1. Copy `deploy/slumberops.env.example` and fill it in: generate `CRON_SECRET` with
   `openssl rand -hex 32`, and uncomment the keys you have.
2. Go to Vercel → **slumberops → Settings → Environment Variables → Import .env**, and select
   **Production + Preview**.
3. Do the same on **eve-agent** with `deploy/eve-agent.env.example`, using the **same** `CRON_SECRET`.
4. **Redeploy both** (Deployments → ⋯ → Redeploy). Env changes apply only to new deployments.

> ⚠️ **Gotcha:** lines starting with `#` are **not imported**. A key you leave commented out
> (`# FACTORY_API_KEY=...`) is silently skipped. Uncomment it and give it a value. Vercel also
> rejects empty values.

### B4. Let the app call the eve agent (Deployment Protection)
New Vercel projects protect deployments with Vercel Authentication, so calls from the app get
redirected to an SSO login page (HTTP 302). Pick one fix:

- **Trusted Sources (recommended, no secret):** in **eve-agent → Settings → Deployment Protection
  → Trusted Sources → Vercel Projects**, add **slumberops** (Production). The app sends its OIDC
  token in both `Authorization` and `x-vercel-trusted-oidc-idp-token`.
- **Bypass secret:** in **eve-agent → Settings → Deployment Protection → Protection Bypass for
  Automation**, create a secret. Set it on **slumberops** as `EVE_PROTECTION_BYPASS`.

Then set `EVE_AGENT_URL=https://eve-agent-<team-slug>.vercel.app` on **slumberops** and redeploy.

### B5. Verify (60 s)
```bash
curl -s https://<app>.vercel.app/api/health          # each integration: live vs fallback
curl -s -o /dev/null -w "%{http_code}\n" https://<app>.vercel.app/api/autopilot   # expect 401
BASE_URL=https://<app>.vercel.app FAST=0 npm run smoke                            # full live check
```
Expected with the app env set: `board: vercel`, `sandbox: vercel`, runs reach `SANDBOX_VERIFIED →
SHIPPED`, and the UI's Board panel shows the task as `completed` with its threaded updates.
`eve: remote` appears once B4 is done, `droid: factory` once `FACTORY_API_KEY` is set, and
`deploy: vercel-api` once `VERCEL_TOKEN` is set.

---

## 0. Tools to install (once)

| Tool | Why | Install / check |
| --- | --- | --- |
| Node.js ≥ 22.18 (26 recommended) | Next.js 16, Board SDK, eve | `node -v` |
| Vercel CLI | link, env pull, deploy, crons | `npm i -g vercel` then `vercel login` |
| Git + GitHub account | Vercel deploys from a repo (or `vercel deploy` directly) | `git --version` |
| Factory account | Droid SDK API key | https://app.factory.ai |
| (optional) `gh` CLI | open PRs with patches later | `brew install gh` |

`npm install` in the repo root installs the SDKs: `@vercel/board`, `@vercel/sandbox`,
`@factory/droid-sdk`, `@vercel/oidc`, `eve`.

---

## 1. Vercel project + OIDC (unlocks Sandbox, Board, eve auth)

Run from the repo root:

```bash
vercel link                  # create/link the "slumberops" project on your team
vercel env pull .env.local   # writes VERCEL_OIDC_TOKEN (valid ~12h; re-run when it expires)
```

- **Vercel Sandbox**: deployed on Vercel, it authenticates automatically with the deployment's
  OIDC token. Locally, `VERCEL_OIDC_TOKEN` from `vercel env pull` is enough.
  - Alternative (CI/other hosts): set `VERCEL_TOKEN`, `VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID`.
    Create the token at https://vercel.com/account/tokens, scoped to your team. Team ID: Team →
    Settings → General. Project ID: Project → Settings → General.
  - Sandbox has to be available on your team (Sandbox is in Vercel's dashboard sidebar).
- Check: the **Vercel Sandbox** chip turns green, and runs report `SANDBOX_VERIFIED` (not `FALLBACK_VERIFIED`).

## 2. Vercel Board (durable queue + audit log)

```bash
# .env.local and Vercel env
BOARD_MODE=vercel
BOARD_CHANNEL=backlog      # optional, default "backlog"
```

- On Vercel, the board acts as the project through its OIDC token: no secret to store.
- Locally, it acts as **you** through your `vercel login`.
- Look at the queue: `vercel board tasks list` / `npx vb read backlog`, or `npx vb inspect` for the web inspector.
- CLI equivalents of what SlumberOps does (handy for the **Best use of Vercel Board** challenge demo):
  ```bash
  vercel board channels create backlog
  vercel board tasks create backlog "Pricing link in the nav 404s"   # a human files a chore → watcher starts a run
  vercel board tasks claim TASK_ID      # SlumberOps claims its own tasks automatically
  vercel board reply TASK_ID "note"     # every state change is a threaded reply
  vercel board tasks complete TASK_ID "verified at PREVIEW_URL"
  ```
- **Watcher** (posting to Board starts a run): deploy, then post from anywhere:
  `npx vb post backlog "Checkout crashes when the payments API returns 503"`. Vercel's board wakes
  `/api/board`, which runs the pipeline and replies in that thread. Only a *deployment's* own
  credentials register watchers, so this works on Vercel, not on `next dev`.
- Without `BOARD_MODE=vercel`, an in-process board (`local({ memory: true })`) is used: same API,
  and the UI's Board panel still shows tasks and threaded updates.

## 3. Factory Droid (autonomous patching)

```bash
FACTORY_API_KEY=fk-...          # https://app.factory.ai → Settings → API Keys
# DROID_TIMEOUT_MS=90000        # optional; unset = no timeout. If set and exceeded, the reviewed patch is used
# optional: a real Factory Workstream on a running Droid daemon
DROID_DAEMON_URL=ws://127.0.0.1:XXXX
```

- With only `FACTORY_API_KEY`, two Droid sessions run **in parallel** through `run()` from
  `@factory/droid-sdk/node` (Diagnose & Patch ∥ Verify & Test). If no `droid` binary is installed,
  the SDK downloads Factory's release to `~/.factory/sdk-droid/` and checks its SHA-256 first.
- With `DROID_DAEMON_URL` too, it starts a **Workstream** via `droid.unstable.workstreams.start()`.
  The account needs Workstreams access.
- **Hosting:** the `droid` binary is about 390 MB, too big for a Vercel Function. So **on Vercel, both
  Droids run inside a Vercel Sandbox VM**: `@factory/cli` is installed from npm, then two `droid exec`
  calls run in parallel (engine `factory-sandbox`, about 35–50 s). Locally, the SDK runs Droid in-process.
  Knobs: `DROID_SANDBOX_TIMEOUT_MS` (default: no timeout), `DROID_IN_SANDBOX=0|1`, `DROID_CLI_VERSION`.
  A Droid patch that fails sandbox verification is retried once with the reviewed patch (bounded retry).
- For the stage demo, run the laptop as the host with `FACTORY_API_KEY` set, so Droid runs live.

## 4. eve agent (durable triage) — `eve-agent/`

```bash
cd eve-agent
npm install
npx eve link --non-interactive --project eve-agent   # creates/links the eve-agent Vercel project
npx eve dev            # local: http://127.0.0.1:2000 (model calls go through Vercel AI Gateway)
npx eve deploy --non-interactive --yes                         # production
```

- **Model access:** the agent uses Vercel **AI Gateway** (`agent/agent.ts`, model
  `openai/gpt-6-luna-fast`), which is paid by the `FACTORY-BUILD` credits from A1. **Link the
  eve project to the same team you redeemed credits on.** After `eve link`, OIDC handles it. Outside Vercel, set
  `AI_GATEWAY_API_KEY` (Vercel → AI Gateway → API Keys). To change the model:
  `npx eve set --model <id>`.
- **eve-agent env vars:** `SLUMBEROPS_URL` (the deployed app URL, for the nightly schedule) and
  `CRON_SECRET` (same value as the app's).
- **Board participation:** after deploying, tell the agent once (eve REPL or web chat):
  *"Watch backlog. When someone posts, triage it and reply in the thread."*
- **SlumberOps app env vars:**

```bash
EVE_AGENT_URL=https://eve-agent-<team-slug>.vercel.app   # or http://127.0.0.1:2000 locally
# Auth: on Vercel the app sends its OIDC token automatically (eve's vercelOidc() accepts it).
EVE_AGENT_TOKEN=                 # optional explicit bearer token
EVE_PROTECTION_BYPASS=           # optional: Deployment Protection bypass secret of the eve project
# EVE_TIMEOUT_MS=15000          # optional; unset = no timeout
```

- To call eve from the app across projects, add the app's project under the eve project's
  **Settings → Deployment Protection → Trusted Sources**, or use the bypass secret above.

## 5. Real Vercel preview deployments (Ship step)

```bash
VERCEL_TOKEN=...            # https://vercel.com/account/tokens (team scope)
VERCEL_TEAM_ID=team_...     # needed if the token is team-scoped
PREVIEW_PROJECT_NAME=slumberops-previews   # optional; created on the first deploy
```

Each verified preset fix is then deployed as a real static preview via `POST /v13/deployments`.

> **Make the previews public for judges:** the first deploy creates a project named
> `slumberops-previews`. Open it → **Settings → Deployment Protection** → set **Vercel Authentication**
> to **Disabled** → Save. Otherwise signed-out visitors get Vercel's login page. The previews only
> contain the synthetic demo sites.
Without a token, the built-in `/preview/<preset>` route serves the verified patch (and `?v=before`
serves the broken original).

## 6. Autopilot (scheduled sweeps)

`vercel.json` registers a **Vercel Cron** job: `/api/autopilot` daily at 09:00 UTC (1 AM PST).

```bash
CRON_SECRET=<random 32+ chars>        # Vercel sends it as "Authorization: Bearer ..."
AUTOPILOT_REPO_URL=https://github.com/<owner>/<repo>   # optional; default runs all presets as canaries
AUTOPILOT_TASKS="Nightly backlog sweep"               # optional
```

There are three layers of autopilot, and each works on its own:
1. **Vercel Cron** → `/api/autopilot` (this app).
2. **eve schedule** `eve-agent/agent/schedules/nightly-sweep.ts`, 1 AM Pacific.
3. **Board watcher**: any new post in `#backlog` starts a run (step 2).

> About ".automations": the installed Vercel CLI (v69) and the SDKs document no `.automations`
> file format, so SlumberOps uses Vercel Cron, eve schedules and Board watchers instead, which are
> all documented and verifiable. If your team has an Automations beta, point it at `GET /api/autopilot`.

## 7. GitHub (custom repo mode)

```bash
GITHUB_TOKEN=ghp_...   # optional: raises GitHub's API limit from 60 to 5,000 requests/hour
```

Public repos work without a token. To keep runs bounded, at most 40 files are fetched
(`REPO_MAX_FILES`).

## 8. Tuning knobs (optional)

| Var | Default | Meaning |
| --- | --- | --- |
| `PACE_MS` | 1200 | Visual pacing between stages in Live mode (0 in Fast-forward) |
| `VERIFY_TIMEOUT_MS` | 15000 | Hard kill for each verification command |
| `SANDBOX_CREATE_TIMEOUT_MS` | 20000 | Microvm boot budget before falling back |
| `SANDBOX_MODE` | (auto) | `off` forces local verification |
| `BOARD_TIMEOUT_MS` | 6000 | Per Board call |
| `DEPLOY_TIMEOUT_MS` | 20000 | Vercel deployment API call |
| `GITHUB_TIMEOUT_MS` | 12000 | Repo fetch |
| `PUBLIC_URL` | (auto) | Origin used in preview links for Board-triggered runs |

---

## Checklist before the demo (≈10 min)

- [ ] A1–A3 done: both Vercel codes redeemed on one team, Factory voucher claimed, every teammate joined
- [ ] A4: "Sleigh ready" request visible in the AI Gateway logs

- [ ] `vercel link && vercel env pull .env.local` → Sandbox chip green locally
- [ ] Set `BOARD_MODE=vercel` locally and in Vercel env → Board chip green
- [ ] Set `FACTORY_API_KEY` in `.env.local` → Droid chip green (run the demo from the laptop)
- [ ] `cd eve-agent && npx eve deploy` → set `EVE_AGENT_URL` → eve chip green
- [ ] Set `VERCEL_TOKEN` (+ `VERCEL_TEAM_ID`) → Deploy chip green
- [ ] Set `CRON_SECRET` in Vercel, then `vercel deploy --prod`
- [ ] Open the production URL on your phone, tap a preset, and confirm it reaches SHIPPED
- [ ] Backup plan: switch on **Fast-forward**. It runs fully locally and finishes in under 5 s.


## Limits

No step has a timeout by default: every `*_TIMEOUT_MS` variable is optional, and 0 or unset means none. A run is bounded only by the function maximum (800 s on Pro, `maxDuration`). Lists in the dashboard load every task, run and deployment (Board pages of 500, Vercel API pages of 100). Requests have no size caps, and repo scans include every scannable file (`REPO_MAX_FILES` optionally caps it).
