/* node test/calc.test.js — plain checks, no framework. */
const assert = require("assert");
const C = require("../calc.js");

let pass = 0;
function t(name, fn) {
  try { fn(); pass++; }
  catch (e) { console.error("FAIL " + name + "\n  " + e.message); process.exitCode = 1; }
}

t("unit price of a 5 kg pack", () => {
  const u = C.unitPrice({ price: 520, size: 5, unit: "pcs" });
  assert.strictEqual(u.perBase, 104); // ₹104 per kg-sized pack
  assert.strictEqual(u.perGram, 104);
});

t("price per 100 g", () => {
  const u = C.unitPrice({ price: 40, size: 500, unit: "g" });
  assert.strictEqual(u.perBase, 8); // ₹8 per 100 g
});

t("bad size does not crash", () => {
  assert.strictEqual(C.unitPrice({ price: 10, size: 0, unit: "g" }), null);
});

t("cheaper pack per unit wins and marks the other", () => {
  const r = C.compareItems([
    { name: "A 1kg", price: 120, size: 1, unit: "pcs" },
    { name: "B 5kg", price: 520, size: 5, unit: "pcs" },
  ]);
  assert.strictEqual(r.rows[1].bestValue, true);
  assert.strictEqual(r.rows[0].bestValue, false);
  assert.ok(Math.abs(r.rows[0].diffPct - 15.4) < 0.01);
});

t("units are compared inside their own group only", () => {
  const r = C.compareItems([
    { name: "g", price: 10, size: 100, unit: "g" },
    { name: "ml", price: 10, size: 100, unit: "ml" },
  ]);
  assert.strictEqual(r.winners.length, 0); // no two items of the same kind
});

t("GST added on top", () => {
  const b = C.gstBill({ items: [{ price: 100, qty: 2 }], rate: 18 });
  assert.strictEqual(b.taxable, 200);
  assert.strictEqual(b.tax, 36);
  assert.strictEqual(b.cgst, 18);
  assert.strictEqual(b.sgst, 18);
  assert.strictEqual(b.igst, 0);
  assert.strictEqual(b.total, 236);
});

t("GST included in the price", () => {
  const b = C.gstBill({ items: [{ price: 118, qty: 1 }], rate: 18, inclusive: true });
  assert.strictEqual(b.taxable, 100);
  assert.strictEqual(b.tax, 18);
  assert.strictEqual(b.total, 118); // never more than the sticker price
});

t("inter-state goes to IGST, no CGST/SGST", () => {
  const b = C.gstBill({ items: [{ price: 1000, qty: 1 }], rate: 28, interState: true });
  assert.strictEqual(b.cgst, 0);
  assert.strictEqual(b.sgst, 0);
  assert.strictEqual(b.igst, 280);
});

t("CGST + SGST always equal the total tax", () => {
  const b = C.gstBill({ items: [{ price: 999, qty: 3 }], rate: 5 });
  assert.strictEqual(C.money(b.cgst + b.sgst), C.money(b.tax));
});

t("two-digit rounding survives", () => {
  const b = C.gstBill({ items: [{ price: 33.33, qty: 3 }], rate: 12 });
  assert.strictEqual(b.total, 111.99);
});

t("built-in tip always says something", () => {
  const tip = C.localTip([{ name: "Milk", price: 30, size: 500, unit: "ml" }], { total: 30, tax: 1.5, rate: 5 });
  assert.ok(tip.length > 40);
});

console.log(pass + " checks passed");
