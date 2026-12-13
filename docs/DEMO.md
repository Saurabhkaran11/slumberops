# 3-minute demo script and pitch deck

**Setup before you go on stage:** open the production URL on the laptop (projector) **and** on
your phone. Leave the mode on **Live stream**. Run one preset beforehand so the sandbox is warm.
Open a terminal tab for `npx vb read backlog`.
Backup: if Wi-Fi dies, flip to **Fast-forward**. Everything then runs locally in under 5 seconds.

---

## Slide-by-slide

### Slide 1 — Problem (0:00–0:25)
**Title:** "Your backlog follows you home for the holidays."
- A screenshot of a real backlog: "fix broken pricing link (opened 9 months ago)", "contrast fails a11y", "billing API has no retries"
- Stat line: *Small chores, never urgent, always there. And on-call still gets paged at 2 AM.*

> **Say:** "Every team has a pile of small, boring, important chores: broken links, accessibility
> debt, flaky API calls. They're never urgent enough for a sprint, so they follow you home. We asked:
> what if your backlog ran overnight, on its own, and you just… slept?"

### Slide 2 — Solution (0:25–0:45)
**Title:** "SlumberOps: an autonomous software factory that works the night shift."
- File it → triaged → patched → **proven** → shipped. No babysitting.
- Works from any phone. Zero setup. One tap.

> **Say:** "SlumberOps takes a backlog item in plain English or a GitHub repo, and runs it through
> a factory: an agent triages it, Droids fix it, a microVM proves the fix, and Vercel ships a
> preview. The key word is *proves*. Every fix is verified by reproducing the bug first."

### Slide 3 — Architecture on Vercel + Factory (0:45–1:10)
**Diagram:** the HLD from `ARCHITECTURE.md`: device → **eve** → **Vercel Board** → **Factory Droid Workstream** → **Vercel Sandbox** → **Vercel preview**, with **Cron/eve schedule/Board watcher** for autopilot.

> **Say:** "The **eve** agent triages and splits the work. **Vercel Board** is our durable queue:
> every item is a claimed task, and every state change is a threaded reply. That's the audit log
> you read with coffee. **Factory Droids** run as a Workstream: one diagnoses and patches, one
> reviews in parallel. **Vercel Sandbox** runs the tests in a Firecracker microVM with the network
> denied, first on the original code and then on the fix. **Vercel** ships the preview. Every step
> has a timeout and a real fallback, so it never hangs at 3 AM, or on stage."

### Slide 4 — LIVE demo (1:10–2:30)
Switch to the browser.

1. **(1:10)** Hold up your phone: "No login. Anyone can do this right now." Tap **🛟 API Error Resilience** on the phone; the laptop shows the same app.
   > "This is a billing client that pages on-call three times a week."
2. **(1:20)** Point at the timeline as it moves:
   > "eve triaged it as **P0**." → "It's now a claimed task on **Vercel Board**." → "The Droids are working."
3. **(1:35)** Point at the Verification card, left column, red ✕:
   > "Before touching anything, we reproduced it in the sandbox: it retries nothing, hangs forever on a dead upstream, and swallows 404s. Four of four checks fail."
4. **(1:50)** Right column turns green ✓:
   > "Same tests, same microVM, after the patch: retries with backoff, a one-second timeout, typed errors. All green."
5. **(2:00)** Open the diff, then click **Open preview**:
   > "Here's the patch, and here's the shipped preview."
6. **(2:10)** Tap **🔗 Broken Links** on the laptop, then open **Before** and **Preview** side by side:
   > "Same factory, different chore: four dead links, gone."
7. **(2:20)** Terminal: `npx vb read backlog`, or point at the **Vercel Board** panel:
   > "And here's what you wake up to: every run on the Board with its full thread."

### Slide 5 — Why Orion / holiday impact (2:30–3:00)
**Title:** "Ship while you sleep. Actually sleep."
- Autopilot: **Vercel Cron**, an **eve schedule**, and the **Board watcher**. Post a chore from Slack/GitHub (Board sync) and it's handled by morning.
- Zero late-night babysitting → the Orion promise: *temperature-perfect, uninterrupted sleep.*
- Next: PRs via GitHub sync, per-repo policies, team grants.

> **Say:** "SlumberOps runs nightly on Vercel Cron and an eve schedule, and anyone can file a chore
> straight onto the Board from Slack or GitHub. You don't babysit your backlog, you don't get paged
> for a missing retry, and you don't bring work home for the holidays. Orion keeps the bed at the
> perfect temperature; SlumberOps keeps your pager quiet. Sleep soundly. Thank you."

---

## Timing cheat sheet

| Time | Beat |
| --- | --- |
| 0:00 | Problem |
| 0:25 | Solution |
| 0:45 | Architecture |
| 1:10 | Phone tap: API resilience |
| 1:35 | Red before-checks |
| 1:50 | Green after-checks |
| 2:00 | Diff + preview |
| 2:10 | Broken links before/after |
| 2:20 | Board audit log |
| 2:30 | Autopilot + Orion close |

## Likely judge questions

- **"Is this real or mocked?"** The verification scripts really execute: green chips mean sponsor
  services, amber means a local isolated process running the same code. The UI labels every event
  `live` or `fallback`. The "before" run *fails* on the original code, which is how you know the
  checks are real.
- **"What if the Droid writes a bad patch?"** The sandbox catches it. The run retries once with a
  reviewed patch, otherwise it marks FAILED with the failing checks. Nothing ships unverified.
- **"Security?"** The sandbox runs with network `deny-all`. The Board uses OIDC with no stored
  secrets. Droid keys stay server-side.
- **"Are these bugs realistic?"** Open `/examples`: every example links to real issues, PRs and
  advisories with the same bug (Express open-redirect CVE-2024-29041, Supabase case-insensitive
  emails, WooCommerce "Coupon applied twice"), each checked on GitHub on Dec 13.
- **"Does it open pull requests?"** Not yet. It produces a verified patch and says so in the UI; a
  person decides whether to merge.
- **"Custom repos?"** Paste a public GitHub URL. It scans up to 40 files, auto-fixes the safe
  classes (alt text, `rel=noopener`, `lang`), verifies in the sandbox, and gives you a `.patch`.
