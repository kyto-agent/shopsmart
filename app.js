(function () {
  "use strict";
  var C = window.ShopCalc;
  var KEY = "shopsmart.v1";

  var state = {
    items: [],
    rate: 18,
    supply: "intra",
    inclusive: false,
    tip: null,
    tipSource: "local"
  };

  var $ = function (id) { return document.getElementById(id); };
  var body = $("itemBody");
  var money = C.fmt;

  /* ---------- persistence ---------- */
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        items: state.items, rate: state.rate, supply: state.supply, inclusive: state.inclusive
      }));
    } catch (e) { /* private mode, ignore */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return false;
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.items) || !d.items.length) return false;
      state.items = d.items.map(norm);
      state.rate = Number(d.rate) || 0;
      state.supply = d.supply === "inter" ? "inter" : "intra";
      state.inclusive = !!d.inclusive;
      return true;
    } catch (e) { return false; }
  }
  function norm(it) {
    return {
      name: String(it && it.name != null ? it.name : ""),
      price: num(it && it.price),
      qty: num(it && it.qty) || 1,
      size: num(it && it.size) || 1,
      unit: it && C.UNITS[it.unit] ? it.unit : "pcs"
    };
  }
  function num(v) {
    var x = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/,/g, ""));
    return isFinite(x) ? x : 0;
  }

  /* ---------- table ---------- */
  function row(item, i) {
    var tr = document.createElement("tr");
    tr.dataset.i = i;
    tr.innerHTML =
      '<td class="c-name"><input type="text" data-k="name" placeholder="e.g. Rice 1 kg" value="' + esc(item.name) + '" aria-label="Item name"></td>' +
      '<td class="c-num"><input type="number" class="num" data-k="price" min="0" step="0.01" inputmode="decimal" value="' + show(item.price) + '" placeholder="Price ₹" aria-label="Price in rupees"></td>' +
      '<td class="c-qty"><input type="number" class="num" data-k="qty" min="1" step="1" inputmode="numeric" value="' + show(item.qty) + '" placeholder="Qty" aria-label="Quantity"></td>' +
      '<td class="c-size"><input type="number" class="num" data-k="size" min="0" step="any" inputmode="decimal" value="' + show(item.size) + '" placeholder="Size" aria-label="Pack size"></td>' +
      '<td class="c-unit"><select data-k="unit" aria-label="Unit">' +
        '<option value="g"' + (item.unit === "g" ? " selected" : "") + ">g</option>" +
        '<option value="ml"' + (item.unit === "ml" ? " selected" : "") + ">ml</option>" +
        '<option value="pcs"' + (item.unit === "pcs" ? " selected" : "") + ">pcs</option>" +
      "</select></td>" +
      '<td class="cost-cell"></td>' +
      '<td class="c-del"><button class="del" type="button" title="Remove" aria-label="Remove ' + esc(item.name || "item") + '">&times;</button></td>';
    return tr;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function show(v) { return v === 0 ? "" : String(v); }

  function renderTable() {
    body.innerHTML = "";
    state.items.forEach(function (it, i) { body.appendChild(row(it, i)); });
    $("emptyNote").style.display = state.items.length ? "none" : "block";
  }

  body.addEventListener("input", function (e) {
    var el = e.target;
    var k = el.dataset.k;
    if (!k) return;
    var tr = el.closest("tr");
    var i = Number(tr.dataset.i);
    if (!state.items[i]) return;
    if (k === "name") state.items[i].name = el.value;
    else if (k === "unit") state.items[i].unit = el.value;
    else state.items[i][k] = num(el.value);
    save();
    compute();
  });

  body.addEventListener("click", function (e) {
    if (!e.target.classList.contains("del")) return;
    var i = Number(e.target.closest("tr").dataset.i);
    state.items.splice(i, 1);
    save();
    renderTable();
    compute();
  });

  $("addItem").addEventListener("click", function () {
    state.items.push({ name: "", price: 0, qty: 1, size: 1, unit: "pcs" });
    save();
    renderTable();
    compute();
    var rows = body.querySelectorAll('input[data-k="name"]');
    if (rows.length) rows[rows.length - 1].focus();
  });

  /* ---------- comparison ---------- */
  function renderCompare(cmp) {
    var host = $("cmpBody");
    if (!state.items.length) {
      host.innerHTML = '<p class="summary">Nothing to compare yet.</p>';
      return;
    }
    var groups = {};
    cmp.rows.forEach(function (r) { if (r.valid) (groups[r.unit] = groups[r.unit] || []).push(r); });

    var keys = Object.keys(groups);
    if (!keys.length) {
      host.innerHTML = '<p class="summary">Put in a price and a pack size above to see the price per unit.</p>';
      return;
    }

    var html = "";
    keys.forEach(function (unit) {
      var list = groups[unit].slice().sort(function (a, b) { return a.perBase - b.perBase; });
      var max = list[list.length - 1].perBase || 1;
      html += '<div class="group"><h3>' + esc(label(unit)) + "</h3>";
      list.forEach(function (r) {
        var w = Math.max(6, Math.round((r.perBase / max) * 100));
        var showBar = list.length > 1;
        var extra = "";
        if (r.bestValue) extra = '<span class="pill">best value</span>';
        else if (r.diffPct !== null && r.diffPct > 0) extra = '<span class="pill warn">+' + r.diffPct + "%</span>";
        html +=
          '<div class="bar' + (r.bestValue ? " win" : "") + '">' +
            '<span class="name">' + esc(r.name) + extra + "</span>" +
            '<span class="val">' + money(r.perBase) + " / " + esc(r.label) + "</span>" +
          "</div>" +
          (showBar ? '<div class="track"><div class="fill" style="width:' + w + '%"></div></div>' : "");
      });
      html += "</div>";
    });

    if (cmp.winners.length) {
      var parts = cmp.winners.map(function (w) {
        var others = groups[w.unit].filter(function (r) { return !r.bestValue && r.diffPct > 0; });
        var worst = others.sort(function (a, b) { return b.diffPct - a.diffPct; })[0];
        var tail = worst ? "; " + esc(worst.name) + " costs " + worst.diffPct + "% more" : "";
        return "<b>" + esc(w.name) + "</b> is cheapest at " + money(w.perBase) + " per " + esc(w.label) + tail;
      });
      html += '<p class="summary">' + parts.join(" · ") + ".</p>";
    } else {
      html += '<p class="summary">Add a second pack of the same kind (say 500 g and 1 kg) and the cheaper one is marked automatically.</p>';
    }
    host.innerHTML = html;
  }
  function label(unit) { return C.UNITS[unit] ? C.UNITS[unit].label : unit; }
  function sizeLabel(size, unit) {
    if (unit === "g" && size >= 1000) return (size / 1000).toFixed(size % 1000 ? 1 : 0) + " kg";
    if (unit === "ml" && size >= 1000) return (size / 1000).toFixed(size % 1000 ? 1 : 0) + " L";
    return size + " " + unit;
  }

  /* ---------- receipt ---------- */
  function renderReceipt(bill) {
    var host = $("receipt");
    if (!bill.lines.length) {
      host.innerHTML = '<div class="r-head"><div class="r-t">TAX INVOICE</div><div class="r-s">nothing to bill yet</div></div>';
      return;
    }
    var h = '<div class="r-head"><div class="r-t">TAX INVOICE</div><div class="r-s">SHOPSMART · GST ' + bill.rate + "% · " +
      (bill.interState ? "inter-state (IGST)" : "intra-state (CGST + SGST)") + "</div></div>" +
      '<div class="rule"></div>';

    bill.lines.forEach(function (l) {
      h += '<div class="row"><span class="n">' + esc(l.name) + "</span><span class=\"v\">" + money(l.total) + "</span></div>";
      h += '<div class="row sub"><span class="n">' + l.qty + " x " + money(l.price) +
        (l.size && l.size !== 1 ? " (" + esc(sizeLabel(l.size, l.unit)) + ")" : "") +
        "</span><span class=\"v\">taxable " + money(l.taxable) + "</span></div>";
    });

    h += '<div class="rule"></div>';
    h += '<div class="row"><span class="n">Taxable value</span><span class="v">' + money(bill.taxable) + "</span></div>";
    if (bill.interState) {
      h += '<div class="row"><span class="n">IGST @ ' + bill.rate + "%</span><span class=\"v\">" + money(bill.igst) + "</span></div>";
    } else {
      h += '<div class="row"><span class="n">CGST @ ' + (bill.rate / 2) + "%</span><span class=\"v\">" + money(bill.cgst) + "</span></div>";
      h += '<div class="row"><span class="n">SGST @ ' + (bill.rate / 2) + "%</span><span class=\"v\">" + money(bill.sgst) + "</span></div>";
    }
    h += '<div class="rule"></div>';
    h += '<div class="row total"><span class="n">TOTAL</span><span class="v">' + money(bill.total) + "</span></div>";
    h += '<div class="row sub"><span class="n">' + bill.lines.reduce(function (s, l) { return s + l.qty; }, 0) +
      " item(s)</span><span class=\"v\">" + (bill.inclusive ? "prices include GST" : "GST added on top") + "</span></div>";
    host.innerHTML = h;
  }

  /* ---------- compute all ---------- */
  function compute() {
    var cmp = C.compareItems(state.items);
    var bill = C.gstBill({
      items: state.items,
      rate: state.rate,
      interState: state.supply === "inter",
      inclusive: state.inclusive
    });

    // per-row unit price cells (no re-render, so typing keeps focus)
    cmp.rows.forEach(function (r) {
      var tr = body.querySelector('tr[data-i="' + r.index + '"]');
      if (!tr) return;
      var cell = tr.querySelector(".cost-cell");
      cell.textContent = r.valid ? money(r.perBase) + " / " + r.label : "—";
      cell.classList.toggle("best", r.bestValue);
    });

    renderCompare(cmp);
    renderReceipt(bill);
    state.last = { cmp: cmp, bill: bill };

    state.tipSource = "local";
    state.tip = C.localTip(state.items, bill);
    paintTip();
  }

  function paintTip() {
    $("tip").textContent = state.tip || "Add a couple of packs above and a tip will appear here.";
    var b = $("tipMode");
    b.textContent = state.tipSource === "ai" ? "from AI" : "built-in";
    b.classList.toggle("ai", state.tipSource === "ai");
  }

  /* ---------- controls ---------- */
  $("rate").addEventListener("change", function (e) { state.rate = Number(e.target.value); save(); compute(); });
  $("supply").addEventListener("change", function (e) { state.supply = e.target.value; save(); compute(); });
  $("inclusive").addEventListener("change", function (e) { state.inclusive = e.target.checked; save(); compute(); });

  $("printBtn").addEventListener("click", function () { window.print(); });

  $("demoBtn").addEventListener("click", function () { state.items = demo(); state.tipSource = "local"; save(); renderTable(); compute(); });
  $("resetBtn").addEventListener("click", function () {
    state.items = []; state.tipSource = "local"; state.tip = null; save(); renderTable(); compute();
    try { localStorage.removeItem(KEY); } catch (e) {}
  });

  /* ---------- AI tip ---------- */
  $("tipBtn").addEventListener("click", function () {
    var btn = this;
    if (!state.items.length) { note("Add at least one item first."); return; }
    btn.disabled = true;
    note("asking…");
    var payload = summaryFor();
    fetch("api/tip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ summary: payload })
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }, function () { return { ok: false, status: r.status, j: null }; });
    }).then(function (res) {
      if (res.ok && res.j && res.j.tip) {
        state.tip = res.j.tip;
        state.tipSource = "ai";
        paintTip();
        note(res.j.model ? "one call to " + res.j.model : "one short AI call");
      } else {
        fallBack(res.j && res.j.message);
      }
    }).catch(function () { fallBack(); }).then(function () { btn.disabled = false; });
  });

  function fallBack(msg) {
    state.tipSource = "local";
    state.tip = C.localTip(state.items, state.last && state.last.bill);
    paintTip();
    note(msg || "AI is not set up on this copy, so here is the built-in tip.");
  }
  function note(t) { $("tipNote").textContent = t; }

  function summaryFor() {
    var cmp = state.last.cmp, bill = state.last.bill;
    var items = cmp.rows.filter(function (r) { return r.valid; }).map(function (r) {
      return r.name + ": " + money(r.price) + " for " + r.size + " " + r.unit + " (" + money(r.perBase) + " per " + r.label + ")";
    });
    return "Basket: " + (items.join("; ") || "empty") + ". Bill total " + money(bill.total) +
      " including GST " + money(bill.tax) + " at " + bill.rate + "% (" +
      (bill.interState ? "inter-state" : "intra-state") + ").";
  }

  function demo() {
    return [
      { name: "Basmati rice 1 kg", price: 120, qty: 1, size: 1000, unit: "g" },
      { name: "Basmati rice 5 kg", price: 520, qty: 1, size: 5000, unit: "g" },
      { name: "Toned milk 500 ml", price: 30, qty: 2, size: 500, unit: "ml" }
    ];
  }

  /* ---------- boot ---------- */
  var had = load();
  if (!had) state.items = demo();
  $("rate").value = String(state.rate);
  $("supply").value = state.supply;
  $("inclusive").checked = state.inclusive;
  renderTable();
  compute();
})();
