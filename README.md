# 🌙 SlumberOps

**Your backlog runs overnight. You sleep.**

### ▶ Watch the demo (2:59, narrated) · also on YouTube: https://youtu.be/UkiBlB5yn8k



https://github.com/user-attachments/assets/7b193633-71d5-4195-aef9-db6aedfb4747



SlumberOps is an autonomous software factory for the neglected backlog: broken links, accessibility
debt, flaky API calls, repetitive chores. You file an item in plain English (or paste a GitHub repo).
An **eve** agent triages it, **Vercel Board** queues it as a durable task, a **Factory Droid
Workstream** patches it, a **Vercel Sandbox** microVM *proves* the fix by reproducing the bug first,
and **Vercel** ships a preview. It runs from any phone with zero setup, and it keeps running on
autopilot every night.

> Built for **Sleigh the Backlog** · Vercel × Factory × Orion Hackathon, San Francisco.
> *Don't bring your backlog home for the holidays. Sleep soundly.*

---

## Pitch deck

8 slides: problem, solution, Vercel and Factory architecture, proof, real-world bugs, dashboard, try it. Open it at [slumberops.vercel.app/pitch](https://slumberops.vercel.app/pitch) (arrow keys to move) or download the [PDF](docs/SlumberOps-pitch-deck.pdf). Demo script: [docs/DEMO.md](docs/DEMO.md).

## Screenshots

Dark is the default. Light mode and the optional liquid glass style are under the sun and glass buttons in the header, or **Settings → Appearance**. Add `?theme=light` or `?glass=1` to any URL to preview them.

| Before: dark (default) | After: light | After: liquid glass |
| --- | --- | --- |
| ![Overview, dark](docs/screenshots/before-overview.png) | ![Overview, light](docs/screenshots/after-overview-light.png) | ![Overview, liquid glass](docs/screenshots/after-overview-glass.png) |
| ![Landing, dark](docs/screenshots/before-landing.png) | ![Landing, light](docs/screenshots/after-landing-light.png) | ![Landing, liquid glass](docs/screenshots/after-landing-glass.png) |
| ![Backlog, dark](docs/screenshots/before-backlog.png) | ![Backlog, light](docs/screenshots/after-backlog-light.png) | ![Overview, light glass](docs/screenshots/after-overview-light-glass.png) |

## Why it matters

Small chores are never urgent enough for a sprint, so they pile up, page on-call at 2 AM, and
follow engineers home for the holidays. SlumberOps works the night shift instead, and it never ships
a fix it hasn't verified.

## Features

- **1-tap live presets, no sign-in.** Six real neglected codebases with real, reproducible bugs:
  - 🔗 **Broken Links & SEO Hygiene**: dead links, missing titles/meta, unsafe `target=_blank`
  - ♿ **Accessibility & Contrast**: WCAG contrast math, unnamed buttons, missing alt/lang/labels
  - 🛟 **API Error Resilience**: fault-injected retries, timeouts, typed 4xx errors, URL encoding
  - 🔐 **Security Hardening**: open redirect, stored XSS, path traversal, unsalted MD5 passwords
  - 🛒 **Checkout Total Bugs**: floating-point rounding, stacking coupons, off-by-one free-shipping cutoff, price formatting
  - 🧾 **Signup Validation Bugs**: case-sensitive duplicate accounts, valid emails rejected, untrimmed input, weak passwords

  Each example mirrors bugs real projects have filed and fixed (for example the Express open-redirect advisory, Supabase's case-insensitive email fix, WooCommerce's "Coupon applied twice"). The **Real-world examples** page (`/examples`) lists 18 verified issues, pull requests and advisories with their status and change type.
- **Custom mode.** Paste a public GitHub repo and/or plain-English tasks. SlumberOps scans the repo,
  auto-fixes the safe classes, verifies the result, and hands you a `.patch`.
- **Proof, not promises.** Every run executes the checks on the original code first (they must
  fail), then on the patch (they must pass), in the same microVM.
- **Live stream or Fast-forward.** Real sponsor services with visible pacing, or a fully local run in
  under 5 s as a stage-safe backup.
- **Never hangs.** Every step has a timeout and a real fallback. The UI labels each event `live` or
  `fallback`.
- **Autopilot.** Vercel Cron nightly sweep, an eve schedule, and a Board watcher: post a chore to
  `#backlog` (or from Slack/GitHub via Board sync) and it's handled by morning.
- **Works on any device.** Single column on phones, split stream + preview on desktop.

## How it works

```
device ─► /api/sleigh (SSE) ─► eve triage ─► Vercel Board task (claimed, threaded audit log)
       ─► Vercel Sandbox: reproduce bugs ─► Factory Droids: Diagnose & Patch ∥ Verify & Test
       ─► Vercel Sandbox: verify patch ─► Vercel preview deployment ─► Board task completed
States: QUEUED → TRIAGED → DROID_WORKING → SANDBOX_VERIFIED | FALLBACK_VERIFIED → SHIPPED (or FAILED)
```

Full HLD/LLD, latency budget and data models: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Sponsor tech

| Sponsor | What SlumberOps uses it for |
| --- | --- |
| **Vercel** | Next.js 16 on Vercel Functions, `@vercel/board` (queue, tasks, threads, watcher), `@vercel/sandbox` (Firecracker microVM, network deny-all), Deployments API (preview URLs), Vercel Cron, OIDC, AI Gateway |
| **Vercel eve** | `eve-agent/`: durable triage agent with a `triage_backlog` tool, Board extension, nightly schedule |
| **Factory** | `@factory/droid-sdk`: Workstreams (`workstreams.start`) or two parallel Droid sessions |
| **Orion** | The point of it all: uninterrupted, temperature-perfect sleep, with no late-night babysitting |

## Quickstart

```bash
npm install
npm run dev                 # http://localhost:3000, no keys needed
npm run smoke               # in another terminal: 60-second end-to-end check
```

Deploy:

```bash
vercel link
vercel env pull .env.local  # Sandbox OIDC for local runs
vercel deploy --prod
```

The eve agent deploys separately: `cd eve-agent && npm install && npx eve deploy`.

**Every tool, API key and hackathon credit (Vercel codes `FACTORY-BUILD` / `FACTORY-BUILD-PRO`,
Factory voucher, AI Gateway connection), step by step: [SETUP.md](SETUP.md).** Copy `.env.example`
to `.env.local`. Vercel import-ready env templates: [`deploy/`](deploy/).

**Submitting? See [SUBMISSION.md](SUBMISSION.md)** for the copy-paste answers, video outline and
judging map. Official builder guide: https://sleigh-backlog-deck.vercel.app/guide

### 60-second smoke test

`npm run smoke` (or `BASE_URL=https://your-app.vercel.app npm run smoke`) checks:
1. `/api/health` responds and lists the mode of each integration
2. each of the 3 presets reaches **SHIPPED**
3. the bugs reproduce before the patch, and all checks pass after it
4. each preview URL responds
5. the polling fallback has the run's events
6. the Board `#backlog` queue lists the tasks
7. invalid requests are rejected with 400

Manual check: open the app on your phone, tap a preset, watch 5 green steps, open the preview.

## Demo

[![Watch the 3-minute SlumberOps demo on YouTube](docs/demo/poster.jpg)](https://youtu.be/UkiBlB5yn8k)

▶ **Watch on YouTube: https://youtu.be/UkiBlB5yn8k** (narrated, 2:59). Also playable at https://slumberops.vercel.app/demo.

- **Demo video (2:59, 1080p, narrated):** [docs/demo/SlumberOps-demo.mp4](docs/demo/SlumberOps-demo.mp4). A real Full run of *Checkout Total Bugs* with every agent live: eve triage, Vercel Board task, two Factory Droids, Vercel Sandbox before/after checks, fixed and verified in 57.8 s. Then a tour of every dashboard page.
- **Extended pitch deck (13 slides, speaker notes):** [PowerPoint](docs/pitch/SlumberOps-pitch.pptx) · [PDF](docs/pitch/SlumberOps-pitch.pdf). The 8-slide web deck is at [/pitch](https://slumberops.vercel.app/pitch).
- **Short cut (2:02, captioned):** [docs/demo/SlumberOps-demo-short.mp4](docs/demo/SlumberOps-demo-short.mp4). A live Full run of *Security Hardening* (4 of 4 checks failing, then 4/4 passing in Vercel Sandbox), the proof and diff, the Overview and the real-world examples. Recorded from production with `scripts/record-demo.mjs`.
- **Live script, video timestamps and judge Q&A:** [docs/DEMO.md](docs/DEMO.md)

## Project structure

```
app/            UI (page.tsx) + API routes (sleigh, board, backlog, health, autopilot) + /preview
lib/            pipeline, state machine, sponsor adapters, presets & fixtures
eve-agent/      standalone eve triage agent
scripts/        smoke test
docs/           architecture, demo script
```

## License

MIT. See [LICENSE](LICENSE).
