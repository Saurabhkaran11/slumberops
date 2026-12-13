import type { PresetScenario } from "../types";

const page = (opts: { head: string; body: string }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
${opts.head}
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
${opts.body}
</body>
</html>
`;

const styles = `body{font-family:system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#111827;background:#ffffff}
nav a{margin-right:1rem}
a{color:#1d4ed8}
footer{margin-top:3rem;font-size:.9rem;color:#374151}
`;

const indexBefore = page({
  head: ``,
  body: `  <nav>
    <a href="/">Home</a>
    <a href="/pricng.html">Pricing</a>
    <a href="/docs/getting-started.html">Docs</a>
  </nav>
  <h1>Acme Cloud</h1>
  <p>Deploy faster. Read the <a href="/docs/start.html">quickstart</a> or check our <a href="/blog/launch.html">launch post</a>.</p>
  <footer>
    <a href="https://github.com/vercel" target="_blank">GitHub</a>
  </footer>`,
});

const indexAfter = page({
  head: `  <title>Acme Cloud — Deploy faster</title>
  <meta name="description" content="Acme Cloud helps teams deploy faster with zero-config previews." />`,
  body: `  <nav>
    <a href="/">Home</a>
    <a href="/pricing.html">Pricing</a>
    <a href="/docs/start.html">Docs</a>
  </nav>
  <h1>Acme Cloud</h1>
  <p>Deploy faster. Read the <a href="/docs/start.html">quickstart</a> or check our <a href="/blog/launch.html">launch post</a>.</p>
  <footer>
    <a href="https://github.com/vercel" target="_blank" rel="noopener noreferrer">GitHub</a>
  </footer>`,
});

const pricingBefore = page({
  head: `  <title>Pricing — Acme Cloud</title>`,
  body: `  <h1>Pricing</h1>
  <p>Free for hobby projects. <a href="/contact.html">Talk to sales</a> for teams.</p>
  <p><a href="/">Back home</a></p>`,
});

const pricingAfter = page({
  head: `  <title>Pricing — Acme Cloud</title>
  <meta name="description" content="Acme Cloud pricing: free for hobby projects, simple plans for teams." />`,
  body: `  <h1>Pricing</h1>
  <p>Free for hobby projects. <a href="mailto:sales@example.com">Talk to sales</a> for teams.</p>
  <p><a href="/">Back home</a></p>`,
});

const docsStart = page({
  head: `  <title>Quickstart — Acme Cloud</title>
  <meta name="description" content="Get your first Acme Cloud deployment live in two minutes." />`,
  body: `  <h1>Quickstart</h1>
  <ol><li>Install the CLI</li><li>Run <code>acme deploy</code></li></ol>
  <p><a href="/">Back home</a></p>`,
});

const blogLaunchBefore = page({
  head: `  <title>We launched — Acme Cloud</title>
  <meta name="description" content="Acme Cloud is generally available today." />`,
  body: `  <h1>We launched</h1>
  <p>See <a href="/pricng.html">pricing</a>.</p>`,
});

const blogLaunchAfter = blogLaunchBefore.replace('href="/pricng.html"', 'href="/pricing.html"');

const verifyScript = `import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";

const root = resolve("site");
const checks = [];
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const pages = walk(root).filter((p) => p.endsWith(".html"));

const broken = [];
const missingMeta = [];
const missingTitle = [];
const unsafeBlank = [];
for (const file of pages) {
  const html = readFileSync(file, "utf8");
  const rel = relative(root, file);
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(https?:|mailto:|tel:|#)/.test(url)) continue;
    const target = url.startsWith("/") ? join(root, url) : join(dirname(file), url);
    const resolved = url.endsWith("/") ? join(target, "index.html") : target;
    if (!existsSync(resolved)) broken.push(rel + " -> " + url);
  }
  if (!/<title>[^<]{3,}<\\/title>/.test(html)) missingTitle.push(rel);
  if (!/<meta\\s+name="description"\\s+content="[^"]{20,}"/.test(html)) missingMeta.push(rel);
  for (const m of html.matchAll(/<a\\b[^>]*target="_blank"[^>]*>/g)) {
    if (!/rel="[^"]*noopener[^"]*"/.test(m[0])) unsafeBlank.push(rel);
  }
}
checks.push({ name: "No broken internal links", pass: broken.length === 0, detail: broken.length ? broken.join(", ") : pages.length + " pages crawled, all links resolve" });
checks.push({ name: "Every page has a <title>", pass: missingTitle.length === 0, detail: missingTitle.length ? "missing: " + missingTitle.join(", ") : "ok" });
checks.push({ name: "Every page has a meta description", pass: missingMeta.length === 0, detail: missingMeta.length ? "missing: " + missingMeta.join(", ") : "ok" });
checks.push({ name: 'target="_blank" links use rel="noopener"', pass: unsafeBlank.length === 0, detail: unsafeBlank.length ? "unsafe in: " + unsafeBlank.join(", ") : "ok" });
const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;

export const brokenLinks: PresetScenario = {
  id: "broken-links",
  title: "Broken Links & SEO Hygiene",
  emoji: "🔗",
  tagline: "4 dead links, missing titles & meta, unsafe target=_blank",
  category: "seo-links",
  priority: "P1",
  backlogItems: [
    "Pricing link in the nav 404s (someone typo'd the URL)",
    "Docs link goes nowhere and 'Talk to sales' points at a deleted page",
    "Homepage has no <title> or meta description, SEO tool keeps yelling",
    "External links open in new tab without rel=noopener",
  ],
  files: [
    { path: "site/index.html", content: indexBefore },
    { path: "site/pricing.html", content: pricingBefore },
    { path: "site/docs/start.html", content: docsStart },
    { path: "site/blog/launch.html", content: blogLaunchBefore },
    { path: "site/styles.css", content: styles },
  ],
  patchedFiles: [
    { path: "site/index.html", content: indexAfter },
    { path: "site/pricing.html", content: pricingAfter },
    { path: "site/blog/launch.html", content: blogLaunchAfter },
  ],
  verifyScript,
  previewEntry: "site/index.html",
};
