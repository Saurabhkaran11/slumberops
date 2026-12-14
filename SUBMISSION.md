# Submission kit: Sleigh the Backlog

**Deadline: 5:45 PM Pacific, Dec 13, 2026. Aim for 5:35.**
Submit at https://community.vercel.com/hackathons/sleigh-the-backlog/rules. Only the Community
portal receives projects. One submission per team; one person submits.
Source: https://sleigh-backlog-deck.vercel.app/guide

## Required items (copy-paste ready)

| Field | SlumberOps answer |
| --- | --- |
| **Project name** | SlumberOps |
| **Team** | *(list all 1–4 builders; every one must have joined the Community hackathon)* |
| **What we built today** | An autonomous software factory for the neglected backlog. File a chore in plain English or paste a GitHub repo; an eve agent triages it, Vercel Board queues it as a claimed task with a threaded audit log, a Factory Droid Workstream patches it, a Vercel Sandbox microVM proves the fix by reproducing the bug first and re-running the checks on the patch, and Vercel ships a preview. |
| **Who it helps** | Engineering teams whose small-but-important chores never make a sprint and page on-call at night: broken links, accessibility debt, missing retries and timeouts, pen-test findings (open redirect, XSS, path traversal, MD5 passwords), checkout rounding and coupon bugs, signup validation bugs. The **Real-world examples** page links 18 verified GitHub issues, PRs and advisories (Express, Vite, Strapi, MUI, WooCommerce, Supabase…) showing each bug class in real projects. |
| **What Factory did** | Droid SDK Workstream with two parallel specialist Droids: *Diagnose & Patch* (edits until `verify.mjs` passes) and *Verify & Test* (independent read-only review). |
| **What Vercel did** | Next.js on Vercel Functions, **Vercel Board** (task queue, claims, threaded audit, watcher that starts runs from new posts), **Vercel Sandbox** (Firecracker VM, network deny-all, before/after verification), **eve** (durable triage agent + nightly schedule), **AI Gateway** (model calls), **Deployments API** (preview URLs), **Vercel Cron** (nightly autopilot). |
| **Working deployment** | https://slumberops.vercel.app (dashboard: https://slumberops.vercel.app/overview, real-world examples: https://slumberops.vercel.app/examples) |
| **Sample input** | Tap the **🔐 Security Hardening** example (or any of the six), or paste: `Login page vulnerable to XSS via the name field` |
| **Steps to try it** | 1. Open the deployment on any device (no sign-in). 2. Leave **Full run** selected and tap **Run this example**. 3. Watch the six steps turn green. 4. In **Proof**, compare the failing "before" checks with the passing "after" checks. 5. Open **Changes** for the diff and **Open preview**. 6. Open **Dashboard → Overview** to see the run, its tests, files changed and service health, all read from Vercel Board and the Vercel API. |
| **Expected result** | The run finishes in about a minute. Security Hardening: before the patch 4/4 checks fail (open redirect, XSS, path traversal, MD5 hash); after it 4/4 pass in Vercel Sandbox. You get the diff, a preview, and a completed Board task with its full thread. |
| **Pitch deck** | https://slumberops.vercel.app/pitch (PDF in the repo: `docs/SlumberOps-pitch-deck.pdf`). Extended 13-slide version with speaker notes: [`docs/pitch/SlumberOps-pitch.pdf`](docs/pitch/SlumberOps-pitch.pdf) ([PowerPoint](docs/pitch/SlumberOps-pitch.pptx)) |
| **Video** | YouTube, **Public or Unlisted, ≤ 3 min**, in the project links. Must show both Factory and Vercel. Recorded file: [`docs/demo/SlumberOps-demo.mp4`](docs/demo/SlumberOps-demo.mp4) (2:59, within the 3:00 limit). Upload it and paste the link here. |
| **Challenges** | Best use of Vercel Board; Best use of Factory Primitives. Put each challenge name and its video timestamp in the description. Suggested description: *Best use of Vercel Board: 0:46 (eve triages, Board task filed and claimed), 1:31 (threaded audit log of every agent and sandbox step), 2:15 (every update posted to the Board). Best use of Factory Primitives: 0:55 (two parallel Factory Droids write the fix), 1:00–1:20 (verified in Vercel Sandbox: before/after checks and the diff).* |

## Before you press submit
- [ ] Deployment opened **signed out / in a private window** and it works
- [ ] Video link opened **signed out** and it plays
- [ ] No credentials, tokens or private data on screen (use Fast-forward or hide `.env.local`)
- [ ] Submission confirmation saved (screenshot), and the primary contact can be reached
- [ ] If something breaks: save team name, links, screenshot and time, and go to check-in **before 5:45**

## Video outline (≤ 3:00, following the guide's pacing)

| Time | Beat | Script line |
| --- | --- | --- |
| 0:00–0:15 | The original task | "We built this for teams whose backlog follows them home. Before, someone had to babysit a flaky billing client that paged on-call three times a week." |
| 0:15–1:00 | The workflow | Tap 🛟 on a phone: eve triages it P0 → Board task claimed → Droids working. "Factory did the patching with a two-Droid Workstream; Vercel did the queue, the sandbox, the agent and the deploy." |
| 1:00–1:30 | The check | Red before-checks → green after-checks in the same Sandbox VM. "We verified it by reproducing the bug first. A person still decides whether to merge." |
| 1:30–2:15 | Harder case | Paste a real GitHub repo → scan, auto-fix, sandbox-verify, download the `.patch`. |
| 2:15–2:45 | **Board challenge** | `vercel board tasks create backlog "…"` → the watcher picks it up → a claimed task → threaded updates → `completed` with the verified preview link. |
| 2:45–3:00 | Close | Nightly autopilot (Cron + eve schedule). "To try it, open the link and tap a preset. Sleep soundly." |

## Judging (30 points, three criteria scored 1–10 with equal weight)

| Criterion | How SlumberOps scores |
| --- | --- |
| **Usefulness:** can the owner use and check the result? | Every run shows before/after checks, the diff, a preview and a Board thread. A `.patch` to apply. Nothing ships unverified. |
| **Creativity** | A night-shift factory that reproduces the bug before fixing it. Board posts trigger runs. The same codemod runs on the server and inside the microVM. |
| **Impact:** time, quality, or what's now possible | Chores close overnight with proof attached. On-call stops getting paged for missing retries. The nightly sweep keeps the backlog from growing back. |

Ties go to usefulness, then impact.

## Optional challenges
- **Best use of Vercel Board** ($200 AI Gateway per eligible member, plus keyboards): trace a task
  from intake → claim → threaded progress → checked result, and show how the owner inspects it
  (`vercel board tasks list`, the UI's Board panel, or `npx vb inspect`). SlumberOps does all of
  this: `lib/board.ts` and `app/api/board/[[...path]]/route.ts`.
- **Best use of Factory Primitives:** show a Droid or Workstream producing a useful artifact and how
  you validated it. SlumberOps: a two-Droid Workstream produces a patch, Vercel Sandbox validates it
  before and after, and a failed live patch is retried once with the reviewed patch (`lib/droid.ts`).

## Prizes (for reference)
1st: $1,800 Vercel + $600 AI Gateway + Mac mini · 2nd: $900 + $300 + HomePod mini · 3rd: $450 + $150.
Orion raffles **two Orion Sleep Systems** among the people on winning rosters.
