import type { PresetScenario } from "../types";

const before = `// Cart pricing for the storefront.
// Support tickets: "charged $60.269999", "used SAVE10 twice", "$50 order paid shipping", "$1234.5".
export const FREE_SHIPPING_MIN = 50;
export const SHIPPING = 5.99;

export function subtotal(items) {
  return items.reduce((sum, i) => sum + i.price * i.qty, 0);
}

export function applyDiscount(cart, code) {
  cart.discounts.push(code);
  return cart;
}

export function total(cart) {
  const sub = subtotal(cart.items);
  const off = cart.discounts.reduce((s, d) => s + (d === "SAVE10" ? sub * 0.1 : 0), 0);
  const shipping = sub > FREE_SHIPPING_MIN ? 0 : SHIPPING;
  return sub - off + shipping;
}

export function formatPrice(amount) {
  return "$" + amount;
}
`;

const after = `// Cart pricing for the storefront. All arithmetic in integer cents.
export const FREE_SHIPPING_MIN = 50;
export const SHIPPING = 5.99;

const cents = (dollars) => Math.round(dollars * 100);
const subtotalCents = (items) => items.reduce((sum, i) => sum + cents(i.price) * i.qty, 0);

export function subtotal(items) {
  return subtotalCents(items) / 100;
}

// A code can be applied once per cart.
export function applyDiscount(cart, code) {
  if (!cart.discounts.includes(code)) cart.discounts.push(code);
  return cart;
}

export function total(cart) {
  const sub = subtotalCents(cart.items);
  const off = cart.discounts.includes("SAVE10") ? Math.round(sub * 0.1) : 0;
  // "Free shipping on orders of $50 or more": the threshold is inclusive.
  const shipping = sub >= cents(FREE_SHIPPING_MIN) ? 0 : cents(SHIPPING);
  return (sub - off + shipping) / 100;
}

export function formatPrice(amount) {
  const [whole, frac] = (Math.round(amount * 100) / 100).toFixed(2).split(".");
  return "$" + whole.replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",") + "." + frac;
}
`;

const readme = `# storefront-pricing

Finance flagged rounding drift in last month's reconciliation. Run the pricing suite with: node verify.mjs
`;

const verifyScript = `import { applyDiscount, formatPrice, total } from "./cart/pricing.mjs";

const checks = [];
async function check(name, fn) {
  try {
    checks.push({ name, pass: true, detail: String(await fn()) });
  } catch (e) {
    checks.push({ name, pass: false, detail: String(e && e.message ? e.message : e) });
  }
}
const cart = (items) => ({ items, discounts: [] });

await check("Totals are exact to the cent", () => {
  const t = total(cart([{ price: 19.99, qty: 3 }, { price: 0.07, qty: 1 }, { price: 0.23, qty: 1 }]));
  if (t !== 60.27) throw new Error("expected 60.27, charged " + t);
  return "60.27";
});

await check("A discount code applies only once", () => {
  const c = cart([{ price: 20, qty: 1 }]);
  applyDiscount(c, "SAVE10");
  applyDiscount(c, "SAVE10");
  const t = total(c);
  if (t !== 23.99) throw new Error("SAVE10 submitted twice gave a total of " + t + " (expected 23.99)");
  return "23.99 with one SAVE10";
});

await check("Free shipping starts at exactly $50", () => {
  const t = total(cart([{ price: 50, qty: 1 }]));
  if (t !== 50) throw new Error("a $50.00 order was charged " + t);
  return "$50.00 order ships free";
});

await check("Prices are formatted for customers", () => {
  const a = formatPrice(1234.5);
  const b = formatPrice(5);
  if (a !== "$1,234.50" || b !== "$5.00") throw new Error("showed " + a + " and " + b);
  return a + ", " + b;
});

const passed = checks.every((c) => c.pass);
console.log("__RESULT__" + JSON.stringify({ passed, checks }));
process.exit(passed ? 0 : 1);
`;

export const checkoutTotals: PresetScenario = {
  id: "checkout-totals",
  title: "Checkout Total Bugs",
  emoji: "🛒",
  tagline: "Rounding drift, stacking coupons, wrong shipping cutoff",
  category: "correctness",
  priority: "P1",
  backlogItems: [
    "Customer was charged $60.269999 instead of $60.27 (floating-point totals)",
    "Submitting the SAVE10 discount code twice applies it twice",
    "Orders of exactly $50 are charged shipping, but the site promises free shipping at $50",
    "Prices show as $1234.5 instead of $1,234.50",
  ],
  files: [
    { path: "cart/pricing.mjs", content: before },
    { path: "README.md", content: readme },
  ],
  patchedFiles: [{ path: "cart/pricing.mjs", content: after }],
  verifyScript,
  previewEntry: null,
};
