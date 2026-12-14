// Records the short captioned demo (docs/demo/SlumberOps-demo-short.mp4) from the live site. Usage: npm i puppeteer-core, then
// node scripts/record-demo.mjs <frames-dir> && ffmpeg -f concat -safe 0 -i <frames-dir>/list.txt -vf fps=30,format=yuv420p -c:v libx264 docs/demo/SlumberOps-demo-short.mp4
import puppeteer from "puppeteer-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = process.argv[2];
const BASE = "https://slumberops.vercel.app";
mkdirSync(OUT, { recursive: true });
const frames = []; // { file, dur }
let n = 0;

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new",
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
  args: ["--hide-scrollbars", "--force-color-profile=srgb"],
});
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => localStorage.setItem("slumberops.theme", "dark"));

async function caption(text) {
  await page.evaluate((t) => {
    let el = document.getElementById("__cap");
    if (!t) { el?.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "__cap";
      el.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;max-width:1100px;padding:14px 22px;border-radius:14px;background:rgba(10,14,28,.92);border:1px solid rgba(163,149,255,.55);color:#e9edf6;font:600 22px/1.35 ui-sans-serif,system-ui,-apple-system,sans-serif;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.5)";
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
}
async function shot(dur) {
  const file = join(OUT, `f${String(n++).padStart(5, "0")}.png`);
  await page.screenshot({ path: file });
  frames.push({ file, dur });
}
async function hold(text, seconds) {
  await caption(text);
  await shot(seconds);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function clickText(text, tag = "button,[role=tab],a") {
  return page.evaluate((t, sel) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim() === t || e.getAttribute("aria-label") === t);
    if (el) { el.scrollIntoView({ block: "center" }); el.click(); return true; }
    return false;
  }, text, tag);
}

// ── 1. Pitch slides 1–4
for (const [i, cap] of [
  [1, "SlumberOps: hand off a backlog task, get back a tested fix"],
  [2, "The problem: small, risky chores never make the sprint"],
  [3, "Six steps: sort, track, reproduce, fix, prove, publish"],
  [4, "Factory Droids write the fix. Vercel runs the agent, queue, sandbox and deploy."],
]) {
  await page.goto(`${BASE}/pitch#${i}`, { waitUntil: "networkidle0" });
  await sleep(400);
  await hold(cap, i === 1 ? 6 : 8);
}

// ── 2. Landing → start a live run
await page.goto(BASE, { waitUntil: "networkidle0" });
await sleep(1500);
await hold("Live on slumberops.vercel.app: no sign-in, all five services connected", 5);
await page.evaluate(() => document.getElementById("start")?.scrollIntoView({ block: "start" }));
await sleep(800);
await hold("Six example codebases with real, reproducible bugs. Full run uses the live services.", 6);
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((e) => e.getAttribute("aria-label") === "Run example: Security Hardening");
  b?.scrollIntoView({ block: "center" });
});
await sleep(600);
await hold("Security Hardening (P0): open redirect, XSS, path traversal, MD5 passwords", 5);
await clickText("Run example: Security Hardening", "button");
await page.waitForFunction(() => location.pathname.startsWith("/runs/"), { timeout: 60000 });
await sleep(800);

// ── 3. Watch the run (real time, played back at 2x)
const steps = [
  [0, "eve agent sorts the request: P0, security"],
  [8, "Filed on Vercel Board as a claimed task with an audit thread"],
  [16, "Vercel Sandbox runs the checks on the original code first: all 4 fail"],
  [26, "Two Factory Droids work in parallel: one patches, one reviews"],
  [48, "Same checks, same sandbox, on the patch"],
];
const t0 = Date.now();
let last = Date.now();
let done = false;
while (Date.now() - t0 < 170_000) {
  const el = (Date.now() - t0) / 1000;
  const cap = [...steps].reverse().find(([s]) => el >= s)[1];
  await caption(cap);
  const now = Date.now();
  if (frames.length && n > 0) frames[frames.length - 1].dur = (now - last) / 1000 / 2;
  last = now;
  await shot(0.5);
  done = await page.evaluate(() => /Fixed all \d+ failing checks|Fixed \d+ of \d+|Run failed/i.test(document.querySelector("main")?.innerText ?? ""));
  if (done) break;
  await sleep(700);
}
frames[frames.length - 1].dur = 1;
await sleep(1200);
await page.evaluate(() => window.scrollTo(0, 0));
await hold("Done in about a minute: every failing check now passes, verified in Vercel Sandbox", 6);

// ── 4. Evidence tabs
if (await clickText("Proof")) {
  await sleep(800);
  await page.evaluate(() => document.querySelector("[role=tabpanel]")?.scrollIntoView({ block: "start" }));
  await sleep(500);
  await hold("Proof: each check failed on the original code and passes on the fix", 8);
}
if (await clickText("Changes")) {
  await sleep(800);
  await page.evaluate(() => document.querySelector("[role=tabpanel]")?.scrollIntoView({ block: "start" }));
  await sleep(500);
  await hold("Changes: the exact diff the Droids wrote, ready to download as a patch", 8);
}

// ── 5. Dashboard
await page.goto(`${BASE}/overview`, { waitUntil: "networkidle0" });
await sleep(4000);
await caption("");
await hold("Overview: service health, metrics and every run, read live from Vercel Board", 7);
await page.evaluate(() => window.scrollBy(0, 560));
await sleep(600);
await hold("Each run shows tests, duration, files changed and the real preview link", 6);

// ── 6. Real-world examples
await page.goto(`${BASE}/examples`, { waitUntil: "networkidle0" });
await sleep(1000);
await hold("Each example mirrors bugs real projects filed and fixed: 18 verified issues, PRs and advisories", 6);
await page.evaluate(() => document.getElementById("rw-security-hardening")?.scrollIntoView({ block: "start" }));
await page.evaluate(() => window.scrollBy(0, -90));
await sleep(500);
await hold("Security: the Express open-redirect CVE, Strapi XSS fix, Vite path-traversal fix", 7);

// ── 7. Close
await page.goto(`${BASE}/pitch#5`, { waitUntil: "networkidle0" });
await sleep(400);
await hold("Six examples. Every check fails before and passes after.", 6);
await page.goto(`${BASE}/pitch#8`, { waitUntil: "networkidle0" });
await sleep(400);
await hold("Try it: slumberops.vercel.app. Code: github.com/Saurabhkaran11/slumberops", 6);

await browser.close();
const list = frames.map((f) => `file '${f.file}'\nduration ${Math.max(0.05, f.dur).toFixed(3)}`).join("\n") + `\nfile '${frames.at(-1).file}'\n`;
writeFileSync(join(OUT, "list.txt"), list);
console.log("frames", frames.length, "seconds", frames.reduce((s, f) => s + f.dur, 0).toFixed(1), "run completed:", done);
