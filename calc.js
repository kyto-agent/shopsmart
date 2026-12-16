/* ShopSmart — pure calculation helpers (no DOM, testable in node). */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ShopCalc = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var UNITS = { g: { per: 100, label: "100 g" }, ml: { per: 100, label: "100 ml" }, pcs: { per: 1, label: "piece" } };

  function n(v) {
    var x = typeof v === "number" ? v : parseFloat(String(v).replace(/,/g, ""));
    return isFinite(x) ? x : 0;
  }
  function money(v) {
    return Math.round((n(v) + Number.EPSILON) * 100) / 100;
  }

  /* price per 100 g / 100 ml / piece, plus the raw per-gram rate */
  function unitPrice(item) {
    var price = n(item.price);
    var size = n(item.size);
    var unit = UNITS[item.unit] ? item.unit : "pcs";
    if (size <= 0) return null;
    var per = UNITS[unit].per;
    return { unit: unit, perBase: (price / size) * per, perGram: price / size, label: UNITS[unit].label, size: size };
  }

  /* ranks items inside each unit group; cheapest per unit gets bestValue */
  function compareItems(items) {
    var rows = (items || []).map(function (it, i) {
      var u = unitPrice(it);
      return {
        index: i,
        name: (it.name || "").trim() || "Item " + (i + 1),
        price: money(it.price),
        size: n(it.size),
        unit: (it.unit || "pcs"),
        valid: !!u && n(it.price) > 0,
        perBase: u ? money(u.perBase) : null,
        perGram: u ? u.perGram : null,
        label: u ? u.label : UNITS[it.unit || "pcs"].label,
        bestValue: false,
        diffPct: null
      };
    });

    var groups = {};
    rows.forEach(function (r) {
      if (!r.valid) return;
      (groups[r.unit] = groups[r.unit] || []).push(r);
    });

    var winners = [];
    Object.keys(groups).forEach(function (unit) {
      var g = groups[unit].slice().sort(function (a, b) { return a.perBase - b.perBase; });
      if (g.length < 2) return;
      var best = g[0];
      best.bestValue = true;
      winners.push({ unit: unit, name: best.name, perBase: best.perBase, label: best.label, count: g.length });
      g.forEach(function (r) {
        if (r === best) return;
        r.diffPct = best.perBase > 0 ? Math.round(((r.perBase - best.perBase) / best.perBase) * 1000) / 10 : null;
      });
    });

    return { rows: rows, winners: winners };
  }

  /* GST bill. prices may be GST-inclusive or exclusive; intra-state splits into CGST+SGST */
  function gstBill(opts) {
    opts = opts || {};
    var items = opts.items || [];
    var rate = n(opts.rate);
    var interState = !!opts.interState;
    var inclusive = !!opts.inclusive;

    var lines = items.map(function (it, i) {
      var qty = n(it.qty) > 0 ? n(it.qty) : 1;
      var gross = money(n(it.price) * qty);
      var taxable = inclusive ? money(gross / (1 + rate / 100)) : gross;
      var tax = inclusive ? money(gross - taxable) : money(taxable * (rate / 100));
      var total = inclusive ? gross : money(taxable + tax);
      return {
        index: i,
        name: (it.name || "").trim() || "Item " + (i + 1),
        qty: qty,
        price: money(it.price),
        size: n(it.size),
        unit: it.unit || "pcs",
        taxable: taxable,
        tax: tax,
        total: total
      };
    });

    var taxableSum = money(lines.reduce(function (s, l) { return s + l.taxable; }, 0));
    var taxSum = money(lines.reduce(function (s, l) { return s + l.tax; }, 0));
    var totalSum = money(lines.reduce(function (s, l) { return s + l.total; }, 0));
    var half = money(taxSum / 2);

    return {
      lines: lines,
      rate: rate,
      interState: interState,
      inclusive: inclusive,
      taxable: taxableSum,
      tax: taxSum,
      cgst: interState ? 0 : half,
      sgst: interState ? 0 : money(taxSum - half),
      igst: interState ? taxSum : 0,
      total: totalSum
    };
  }

  /* deterministic tip when the AI route is off — always available */
  function localTip(items, bill) {
    var cmp = compareItems(items || []);
    var bits = [];
    var waste = cmp.rows.filter(function (r) { return r.valid && r.diffPct !== null && r.diffPct > 0; });
    if (waste.length) {
      var worst = waste.sort(function (a, b) { return b.diffPct - a.diffPct; })[0];
      bits.push(worst.name + " costs " + worst.diffPct + "% more per " + worst.label + " than the best pack of the same kind.");
    }
    if (bill && bill.total > 0) {
      bits.push("The bill comes to " + fmt(bill.total) + ", of which " + fmt(bill.tax) + " is GST at " + bill.rate + "%.");
    }
    if (!bits.length) bits.push("Add two packs of the same kind (for example 500 g and 1 kg) and this line shows which one is cheaper per unit.");
    bits.push("Stores are not required to sell at MRP, so an MRP higher than the shelf price is not overcharging.");
    return bits.join(" ");
  }

  function fmt(v) {
    return "\u20B9" + money(v).toFixed(2);
  }

  return { UNITS: UNITS, unitPrice: unitPrice, compareItems: compareItems, gstBill: gstBill, localTip: localTip, money: money, round2: money, fmt: fmt };
});
