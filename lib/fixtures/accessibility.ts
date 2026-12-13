import type { PresetScenario } from "../types";

const htmlBefore = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Nightly — Sleep tracker</title>
  <link rel="stylesheet" href="app.css" />
</head>
<body>
  <header class="bar">
    <strong>Nightly</strong>
    <button class="icon-btn"><svg width="20" height="20" viewBox="0 0 20 20"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" stroke-width="2"/></svg></button>
  </header>
  <main>
    <img src="hero.svg" width="320" height="160">
    <h1>Sleep soundly tonight</h1>
    <p class="muted">Your backlog ran overnight. 12 chores finished while you slept.</p>
    <a class="cta" href="#start">Start tonight's run</a>
    <form>
      <input type="email" placeholder="Email for the morning report">
      <button type="submit" class="cta">Subscribe</button>
    </form>
  </main>
</body>
</html>
`;

const htmlAfter = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Nightly — Sleep tracker</title>
  <link rel="stylesheet" href="app.css" />
</head>
<body>
  <header class="bar">
    <strong>Nightly</strong>
    <button class="icon-btn" aria-label="Open menu"><svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" stroke-width="2"/></svg></button>
  </header>
  <main>
    <img src="hero.svg" width="320" height="160" alt="Crescent moon over a sleeping laptop">
    <h1>Sleep soundly tonight</h1>
    <p class="muted">Your backlog ran overnight. 12 chores finished while you slept.</p>
    <a class="cta" href="#start">Start tonight's run</a>
    <form>
      <label for="email">Email for the morning report</label>
      <input id="email" type="email" placeholder="you@example.com">
      <button type="submit" class="cta">Subscribe</button>
    </form>
  </main>
</body>
</html>
`;

const cssBefore = `body { font-family: system-ui, sans-serif; margin: 0; color: #111827; background: #ffffff; }
.bar { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; color: #111827; background: #f3f4f6; }
main { max-width: 640px; margin: 0 auto; padding: 24px 16px; }
.muted { color: #9ca3af; background: #ffffff; }
.cta { display: inline-block; padding: 10px 16px; border-radius: 8px; border: 0; color: #ffffff; background: #fbbf24; text-decoration: none; }
.icon-btn { background: transparent; border: 0; color: #111827; }
label { display: block; margin-top: 16px; }
`;

const cssAfter = cssBefore
  .replace(".muted { color: #9ca3af; background: #ffffff; }", ".muted { color: #4b5563; background: #ffffff; }")
  .replace("color: #ffffff; background: #fbbf24;", "color: #ffffff; background: #b45309;")
  .replace(".icon-btn { background: transparent; border: 0; color: #111827; }", ".icon-btn { background: transparent; border: 0; color: #111827; }\n:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }");

const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160"><rect width="320" height="160" rx="16" fill="#1e1b4b"/><circle cx="240" cy="56" r="28" fill="#fde68a"/><circle cx="252" cy="48" r="26" fill="#1e1b4b"/><rect x="90" y="96" width="140" height="40" rx="6" fill="#4338ca"/><text x="160" y="122" font-family="system-ui" font-size="14" fill="#e0e7ff" text-anchor="middle">zzz</text></svg>
`;

const verifyScript = `import { readFileSync } from "node:fs";

const html = readFileSync("app/index.html", "utf8");
const css = readFileSync("app/app.css", "utf8");
const checks = [];

checks.push({ name: "<html> declares a language", pass: /<html[^>]*\\slang="[a-z-]+"/i.test(html), detail: "WCAG 3.1.1" });

const imgs = [...html.matchAll(/<img\\b[^>]*>/g)].map((m) => m[0]);
const noAlt = imgs.filter((t) => !/\\salt="[^"]*"/.test(t));
checks.push({ name: "Images have alt text", pass: noAlt.length === 0, detail: noAlt.length + " of " + imgs.length + " images missing alt (WCAG 1.1.1)" });

const buttons = [...html.matchAll(/<button\\b([^>]*)>([\\s\\S]*?)<\\/button>/g)];
const unnamed = buttons.filter(([, attrs, inner]) => !/aria-label="[^"]+"/.test(attrs) && inner.replace(/<[^>]+>/g, "").trim() === "");
checks.push({ name: "Buttons have an accessible name", pass: unnamed.length === 0, detail: unnamed.length + " icon-only button(s) without aria-label (WCAG 4.1.2)" });

const inputs = [...html.matchAll(/<input\\b[^>]*>/g)].map((m) => m[0]);
const unlabeled = inputs.filter((t) => { const id = (t.match(/\\sid="([^"]+)"/) || [])[1]; return !id || !new RegExp('<label[^>]*for="' + id + '"').test(html); });
checks.push({ name: "Form inputs have labels", pass: unlabeled.length === 0, detail: unlabeled.length + " input(s) rely on placeholder only (WCAG 1.3.1)" });

const lum = (hex) => {
  const n = hex.replace("#", "");
  const full = n.length === 3 ? n.split("").map((c) => c + c).join("") : n;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const lowContrast = [];
const measured = [];
for (const m of css.matchAll(/([^{}]+)\\{([^}]*)\\}/g)) {
  const fg = (m[2].match(/(?:^|;)\\s*color:\\s*(#[0-9a-fA-F]{3,6})/) || [])[1];
  const bg = (m[2].match(/background:\\s*(#[0-9a-fA-F]{3,6})/) || [])[1];
  if (fg && bg) {
    const r = ratio(fg, bg);
    measured.push(m[1].trim() + " " + r.toFixed(2) + ":1");
    if (r < 4.5) lowContrast.push(m[1].trim() + " " + r.toFixed(2) + ":1");
  }
}
checks.push({ name: "Text contrast ≥ 4.5:1 (WCAG AA)", pass: lowContrast.length === 0, detail: lowContrast.length ? "failing: " + lowContrast.join(", ") : measured.join(", ") });

const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;

export const accessibility: PresetScenario = {
  id: "accessibility",
  title: "Accessibility & Contrast Fixes",
  emoji: "♿",
  tagline: "Low-contrast text, unlabeled buttons, missing alt & lang",
  category: "accessibility",
  priority: "P1",
  backlogItems: [
    "Grey helper text is unreadable on white (a11y audit flagged it)",
    "Yellow CTA button fails contrast with white text",
    "Hamburger icon button has no accessible name for screen readers",
    "Hero image missing alt text; page missing lang attribute; email input has no label",
  ],
  files: [
    { path: "app/index.html", content: htmlBefore },
    { path: "app/app.css", content: cssBefore },
    { path: "app/hero.svg", content: heroSvg },
  ],
  patchedFiles: [
    { path: "app/index.html", content: htmlAfter },
    { path: "app/app.css", content: cssAfter },
  ],
  verifyScript,
  previewEntry: "app/index.html",
};
