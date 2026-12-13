import type { PresetScenario } from "../types";

const before = `// Account and content helpers for the customer portal.
// Pen-test report SEC-114 flagged every function in this file.
import { createHash } from "node:crypto";
import path from "node:path";

export const UPLOAD_DIR = "/srv/uploads";

// After login we send people back to ?next=...
export function safeRedirect(next) {
  return next || "/dashboard";
}

// Comments are rendered into the support inbox.
export function renderComment(text) {
  return '<p class="comment">' + text + "</p>";
}

// GET /files/:name serves a customer's upload.
export function resolveUpload(name) {
  return path.join(UPLOAD_DIR, name);
}

export function hashPassword(password) {
  return createHash("md5").update(password).digest("hex");
}

export function verifyPassword(password, stored) {
  return hashPassword(password) === stored;
}
`;

const after = `// Account and content helpers for the customer portal (SEC-114 remediated).
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import path from "node:path";

export const UPLOAD_DIR = "/srv/uploads";

// Only same-site relative paths. Rejects absolute URLs and protocol-relative "//host" tricks.
export function safeRedirect(next) {
  if (typeof next !== "string" || !next.startsWith("/")) return "/dashboard";
  if (next.charAt(1) === "/" || next.charCodeAt(1) === 92) return "/dashboard";
  return next;
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

// User text is escaped before it touches HTML.
export function renderComment(text) {
  return '<p class="comment">' + String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]) + "</p>";
}

// Resolve, then confirm the result is still inside the upload folder.
export function resolveUpload(name) {
  const full = path.resolve(UPLOAD_DIR, String(name));
  if (full !== UPLOAD_DIR && !full.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error("path escapes the upload directory");
  }
  return full;
}

// Salted, slow hash (scrypt) stored as scrypt$salt$hash.
export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return "scrypt$" + salt + "$" + scryptSync(password, salt, 32).toString("hex");
}

export function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
`;

const readme = `# portal-security

Pen-test findings from SEC-114 are still open. Run the security suite with: node verify.mjs
`;

const verifyScript = `import { safeRedirect, renderComment, resolveUpload, hashPassword, verifyPassword } from "./server/security.mjs";

const checks = [];
async function check(name, fn) {
  try {
    checks.push({ name, pass: true, detail: String(await fn()) });
  } catch (e) {
    checks.push({ name, pass: false, detail: String(e && e.message ? e.message : e) });
  }
}

await check("Login redirect stays on this site", () => {
  for (const evil of ["https://evil.example/phish", "//evil.example/phish"]) {
    const got = safeRedirect(evil);
    if (got !== "/dashboard") throw new Error("?next=" + evil + " redirected to " + got);
  }
  if (safeRedirect("/settings") !== "/settings") throw new Error("a normal path was blocked");
  return "external and // URLs fall back to /dashboard";
});

await check("Comments are HTML-escaped (no XSS)", () => {
  const html = renderComment('<img src=x onerror="alert(1)">');
  if (html.includes("<img")) throw new Error("rendered raw markup: " + html);
  return html;
});

await check("Uploads cannot escape their folder", () => {
  let escaped = null;
  try { escaped = resolveUpload("../../etc/passwd"); } catch { escaped = null; }
  if (escaped !== null && !escaped.startsWith("/srv/uploads/")) throw new Error("../../etc/passwd resolved to " + escaped);
  if (resolveUpload("avatar.png") !== "/srv/uploads/avatar.png") throw new Error("normal file broke");
  return "traversal rejected, normal files still served";
});

await check("Passwords are salted and slow-hashed", () => {
  const a = hashPassword("hunter2");
  const b = hashPassword("hunter2");
  if (/^[0-9a-f]{32}$/.test(a)) throw new Error("stored as unsalted MD5: " + a);
  if (a === b) throw new Error("same password produced the same hash (no salt)");
  if (!verifyPassword("hunter2", a) || verifyPassword("wrong", a)) throw new Error("verification is wrong");
  return a.split("$")[0] + " with per-user salt";
});

const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;

export const securityHardening: PresetScenario = {
  id: "security-hardening",
  title: "Security Hardening",
  emoji: "🔐",
  tagline: "Open redirect, XSS, path traversal, MD5 passwords",
  category: "security",
  priority: "P0",
  backlogItems: [
    "Pen test: login ?next= parameter lets attackers redirect users to phishing sites",
    "Pen test: comment text is rendered as raw HTML in the support inbox (stored XSS)",
    "Pen test: /files/../../etc/passwd reads files outside the uploads folder",
    "Passwords are stored as unsalted MD5 hashes",
  ],
  files: [
    { path: "server/security.mjs", content: before },
    { path: "README.md", content: readme },
  ],
  patchedFiles: [{ path: "server/security.mjs", content: after }],
  verifyScript,
  previewEntry: null,
};
