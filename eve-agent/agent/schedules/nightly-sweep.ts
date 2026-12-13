import { defineSchedule } from "eve/schedules";

/**
 * Nightly autopilot: 1:00 AM Pacific, ask the SlumberOps app to sweep the backlog.
 * SLUMBEROPS_URL is the deployed Next.js app; CRON_SECRET matches the app's.
 */
export default defineSchedule({
  cron: "0 1 * * *",
  timezone: "America/Los_Angeles",
  async run({ waitUntil }) {
    const base = process.env.SLUMBEROPS_URL;
    if (!base) {
      console.warn("[nightly-sweep] SLUMBEROPS_URL is not set; skipping");
      return;
    }
    const headers: Record<string, string> = {};
    if (process.env.CRON_SECRET) headers.authorization = `Bearer ${process.env.CRON_SECRET}`;
    waitUntil(
      fetch(`${base.replace(/\/$/, "")}/api/autopilot`, { headers, signal: AbortSignal.timeout(290_000) })
        .then(async (res) => console.log(`[nightly-sweep] autopilot HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`))
        .catch((err: unknown) => console.error("[nightly-sweep] autopilot failed", err)),
    );
  },
});
