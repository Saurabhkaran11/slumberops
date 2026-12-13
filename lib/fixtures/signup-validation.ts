import type { PresetScenario } from "../types";

const before = `// Account signup. Ops tickets: duplicate accounts, valid emails rejected, " bob@x.com " accounts.
const EMAIL = /^[a-z0-9]+@[a-z]+\\.[a-z]{2,3}$/;

export function createUserStore() {
  return { users: [] };
}

export function signup(store, { email, password }) {
  if (!EMAIL.test(email)) throw new Error("invalid email");
  if (password.length < 6) throw new Error("password too short");
  if (store.users.some((u) => u.email === email)) throw new Error("email already registered");
  const user = { id: store.users.length + 1, email };
  store.users.push(user);
  return user;
}
`;

const after = `// Account signup: emails are normalised before validation and uniqueness checks.
const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/;
const COMMON_PASSWORDS = new Set(["password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "letmein123", "iloveyou"]);

export function createUserStore() {
  return { users: [] };
}

export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function signup(store, { email, password }) {
  const clean = normalizeEmail(email);
  if (!EMAIL.test(clean)) throw new Error("invalid email");
  const pw = String(password ?? "");
  if (pw.length < 10 || COMMON_PASSWORDS.has(pw.toLowerCase())) {
    throw new Error("password too weak: use 10 or more characters and avoid common passwords");
  }
  if (store.users.some((u) => u.email === clean)) throw new Error("email already registered");
  const user = { id: store.users.length + 1, email: clean };
  store.users.push(user);
  return user;
}
`;

const readme = `# accounts-signup

Growth reports signup drop-off and support merges duplicate accounts weekly. Run the suite with: node verify.mjs
`;

const verifyScript = `import { createUserStore, signup } from "./auth/signup.mjs";

const checks = [];
async function check(name, fn) {
  try {
    checks.push({ name, pass: true, detail: String(await fn()) });
  } catch (e) {
    checks.push({ name, pass: false, detail: String(e && e.message ? e.message : e) });
  }
}
const strong = "correct horse battery";

await check("Real-world email addresses are accepted", () => {
  const u = signup(createUserStore(), { email: "first.last+news@mail.example.co.uk", password: strong });
  return "accepted " + u.email;
});

await check("Same email in different case is a duplicate", () => {
  const store = createUserStore();
  signup(store, { email: "Ana@Example.com", password: strong });
  try { signup(store, { email: "ana@example.com", password: strong }); } catch (e) {
    if (/already/.test(e.message)) return "second signup rejected";
    throw e;
  }
  throw new Error("created two accounts for the same person");
});

await check("Surrounding whitespace is trimmed", () => {
  const u = signup(createUserStore(), { email: "  bob@example.com  ", password: strong });
  if (u.email !== "bob@example.com") throw new Error("stored as " + JSON.stringify(u.email));
  return "stored as bob@example.com";
});

await check("Weak passwords are rejected", () => {
  for (const weak of ["password", "12345678"]) {
    let accepted = false;
    try { signup(createUserStore(), { email: "weak@example.com", password: weak }); accepted = true; } catch {}
    if (accepted) throw new Error("accepted the password " + JSON.stringify(weak));
  }
  return "common and short passwords rejected";
});

const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;

export const signupValidation: PresetScenario = {
  id: "signup-validation",
  title: "Signup Validation Bugs",
  emoji: "🧾",
  tagline: "Duplicate accounts, valid emails rejected, weak passwords",
  category: "correctness",
  priority: "P1",
  backlogItems: [
    "Ana@Example.com and ana@example.com created two separate accounts",
    "Signup rejects valid emails like first.last+news@mail.example.co.uk",
    "Emails pasted with spaces are saved with the spaces, so login fails later",
    "Users can sign up with the password \"password\"",
  ],
  files: [
    { path: "auth/signup.mjs", content: before },
    { path: "README.md", content: readme },
  ],
  patchedFiles: [{ path: "auth/signup.mjs", content: after }],
  verifyScript,
  previewEntry: null,
};
