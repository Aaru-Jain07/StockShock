/* STOCKSHOCK command centre v9 — Stress lab (what-if + back-test), Ledger (double-entry, hash-chained),
   Live & alerts (weather, FX, outbox), the signed-in user, and the order -> ledger sync.
   Additive: it never touches app.js state; it reads the order book from localStorage and the routes from ss:module.
   Every dynamic string is set with textContent; SVG is built with createElementNS. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t = (k, v) => (window.I18N ? I18N.t(k, v) : k);
  const SND = () => window.SS_SND || { tick() {}, chime() {}, confirm() {}, error() {}, book() {}, module() {} };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, a = {}, parent) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); if (parent) parent.appendChild(n); return n; };
  function inr(x, signed = false) { if (x == null || isNaN(x)) return "—"; const s = x < 0 ? "−" : signed ? "+" : "", a = Math.abs(x); return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(1)} L` : `${s}₹${Math.round(a).toLocaleString("en-IN")}`; }
  const getJSON = (u, opt = {}, ms = 20000) => { const c = new AbortController(); const tm = setTimeout(() => c.abort(), ms); return fetch(u, { ...opt, signal: c.signal }).then((r) => r.json().then((j) => (r.ok ? j : Promise.reject(j)))).finally(() => clearTimeout(tm)); };
  // bookings and alerts need the session the sign-in page saved (the judge demo gets one too); planning never does
  const authH = () => { try { const t = localStorage.getItem("ss_token"); return t ? { Authorization: "Bearer " + t } : {}; } catch (e) { return {}; } };
  const post = (route, body) => getJSON(API + "/" + route, { method: "POST", headers: { "Content-Type": "application/json", ...authH() }, body: JSON.stringify(body) });
  const modNow = () => (location.hash.match(/console\/(\w+)/) || [])[1] || "overview";
  const metric = (label, value, cls = "", sub = "", c) => { const d = el("div", "m"); if (c) d.style.setProperty("--c", c); d.append(el("span", null, label)); const b = el("b", cls, value); d.append(b); if (sub) d.append(el("small", null, sub)); return d; };
  function ring(x, y, cls = "") { if (REDUCED) return; const r = el("i", "sig-ring " + cls); r.style.left = x + "px"; r.style.top = y + "px"; document.body.appendChild(r); setTimeout(() => r.remove(), 950); }
  const ringAt = (node, cls) => { if (!node) return; const b = node.getBoundingClientRect(); ring(b.left + b.width / 2, b.top + b.height / 2, cls); };
  function handoff(mod) { try { const h = JSON.parse(sessionStorage.getItem("ss_handoff") || "null"); if (h && h.mod === mod) { sessionStorage.removeItem("ss_handoff"); return h; } } catch (e) {} return null; }

  /* ------------------------------------------------------------ signed-in user */
  {
    let u = null; try { u = JSON.parse(localStorage.getItem("ss_user") || "null"); } catch (e) {}
    const name = u && u.name ? String(u.name).slice(0, 18) : t("cc.guest");
    $("#userName").textContent = name.toUpperCase(); $("#userInit").textContent = name.charAt(0).toUpperCase();
    try { if (u) sessionStorage.setItem("ss_user", JSON.stringify(u)); } catch (e) {}
    $("#signOut").addEventListener("click", () => { try { localStorage.removeItem("ss_user"); sessionStorage.removeItem("ss_user"); } catch (e) {} location.href = "signin.html"; });
    if (!u) $("#signOut").textContent = t("nav.signin");
  }
  addEventListener("ss:lang", () => { const c = $("#crumb"); if (c) c.textContent = t("mod." + modNow()); });

  /* ------------------------------------------------------------ city search box (shared by Lab and Live) */
  const rememberPlace = (r) => { if (r && /^w\d+$/.test(String(r.id || r.city || ""))) fetch(((window.STOCKSHOCK_API || "") + "/api/atlas/add"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id || r.city }) }).catch(() => {}); };   // a place you pick anywhere joins the opportunity map
  const flagOf = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "📍");
  function citySearch(input, box, onPick) {
    const pickIt = onPick; onPick = (r) => { rememberPlace(r); pickIt(r); };
    box.hidden = false; box.setAttribute("role", "listbox");
    let tm, items = [], hi = -1, seq = 0;
    const show = () => {
      box.textContent = "";
      items.forEach((r, i) => {
        const b = el("button", "sug" + (i === hi ? " is-hi" : "")); b.type = "button"; b.setAttribute("role", "option");
        const mid = el("span"), nm = el("b", null, r.name); if (r.featured) nm.append(el("span", "sug-feat", "featured"));
        mid.append(nm, el("small", null, [r.region, r.country].filter((x, i, a) => x && a.indexOf(x) === i).join(" · ")));
        b.append(el("span", "fl", flagOf(r.cc)), mid, el("span", "apt", r.airport ? "✈ " + r.airport : ""));
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); input.value = r.name; items = []; show(); onPick(r); });
        box.appendChild(b);
      });
      box.classList.toggle("open", items.length > 0 && document.activeElement === input);
      if (window.SS_FITSUG) window.SS_FITSUG(box, input);
      const h = box.querySelector(".is-hi"); if (h) { const t = h.offsetTop, bt = t + h.offsetHeight; if (t < box.scrollTop) box.scrollTop = t; else if (bt > box.scrollTop + box.clientHeight) box.scrollTop = bt - box.clientHeight; } else box.scrollTop = 0;
    };
    input.addEventListener("input", () => { clearTimeout(tm); const q = input.value.trim(); if (q.length < 2) { items = []; show(); return; } const my = ++seq; tm = setTimeout(() => getJSON(`${API}/search?q=${encodeURIComponent(q)}&limit=8`).then((r) => { if (my !== seq) return; items = r.results || []; hi = items.length ? 0 : -1; show(); }).catch(() => {}), 140); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && items.length) { e.preventDefault(); hi = (hi + 1) % items.length; show(); }
      else if (e.key === "ArrowUp" && items.length) { e.preventDefault(); hi = (hi - 1 + items.length) % items.length; show(); }
      else if (e.key === "Enter" && items.length) { e.preventDefault(); const r = items[Math.max(0, hi)]; input.value = r.name; items = []; show(); onPick(r); }
      else if (e.key === "Escape") { items = []; show(); }
    });
    input.addEventListener("focus", () => { if (items.length) show(); else setTimeout(() => input.select(), 0); });
    input.addEventListener("blur", () => setTimeout(() => { box.classList.remove("open"); }, 120));
  }
  const selOf = (r) => (r.featured ? { dest: r.id, name: r.name, cc: r.cc, lat: r.lat, lon: r.lon } : { city: r.id, name: r.name, cc: r.cc, lat: r.lat, lon: r.lon });
  const whereQ = (s) => (s.city ? `city=${encodeURIComponent(s.city)}` : `dest=${encodeURIComponent(s.dest)}`);

  /* ============================================================ STRESS LAB */
  const lab = { sel: { dest: "goa", name: "Goa", cc: "IN" }, kinds: "hotel", risk: "balanced", shock: 0, price: 0, btKey: "" };
  const seg = (id, key, after) => $$(`#${id} button`).forEach((b) => b.addEventListener("click", () => { $$(`#${id} button`).forEach((x) => x.setAttribute("aria-checked", x === b)); lab[key] = b.dataset.v; SND().tick(); after(); }));
  seg("labKind", "kinds", () => loadLab(true)); seg("labRisk", "risk", () => loadLab(true));
  const slide = (id, key) => { const i = $("#" + id), v = $("#" + id + "V"); const paint = () => (v.textContent = (+i.value > 0 ? "+" : "") + i.value + "%"); i.addEventListener("input", () => { lab[key] = +i.value; paint(); SND().tick(0.5); clearTimeout(lab.tm); lab.tm = setTimeout(() => loadLab(false), 220); }); paint(); };
  slide("labShock", "shock"); slide("labPrice", "price");
  citySearch($("#labCity"), $("#labSug"), (r) => { lab.sel = selOf(r); loadLab(true); });
  let labSeq = 0;
  async function loadLab(withBacktest) {
    const q = `${whereQ(lab.sel)}&kinds=${encodeURIComponent(lab.kinds)}&risk=${lab.risk}&weeks=8`, my = ++labSeq;
    $("#labWhere").textContent = lab.sel.name; $("#labMeta").textContent = "…";
    try {
      const w = await getJSON(`${API}/whatif?${q}&shock=${lab.shock}&price=${lab.price}`); if (my !== labSeq) return;
      renderWhatif(w);
    } catch (e) { $("#labMeta").textContent = e && e.error ? e.error : "engine offline"; SND().error(); }
    const key = q;
    if (withBacktest || lab.btKey !== key) {
      lab.btKey = key; $("#btMeta").textContent = "…";
      try { const b = await getJSON(`${API}/backtest?${q}`); renderBacktest(b); } catch (e) { $("#btMeta").textContent = e && e.error ? e.error : "engine offline"; }
      // the whole 2025-26 season for the same city and products, so one window is never read as the whole story
      const sq = q.replace(/&weeks=\d+/, ""), mine = lab.btKey; $("#btSeason").textContent = "2025–26 season: replaying every 8-week window…";
      getJSON(`${API}/proof?${sq}`).then((p) => {
        if (lab.btKey !== mine) return;
        const w = p.windows, t = p.season_total, up = t.profit_uplift_pct;
        $("#btSeason").textContent = `2025–26 season, ${p.destination.name}: STOCKSHOCK beat today's rule in ${w.won} of ${w.n} 8-week windows`
          + ` (${w.tied} tied, ${w.lost} lost) and made ${inr(t.stockshock_profit)} vs ${inr(t.today_profit)} over 48 weeks`
          + (up == null ? "." : ` (${up >= 0 ? "+" : ""}${up}%).`) + (w.tied ? ` A tie means no plan served as many travellers as today's rule and earned more, so the engine shipped today's rule unchanged: it never ships a plan that does worse.` : "")
          + " The chart below is one of those windows.";
      }).catch(() => { if (lab.btKey === mine) $("#btSeason").textContent = ""; });
    }
  }
  function renderWhatif(w) {
    const svg = $("#labHist"); svg.textContent = "";
    const H = w.hist, n = H.stockshock.length, max = Math.max(1, ...H.stockshock, ...H.today), X0 = 46, X1 = 548, Y0 = 186, Y1 = 28, bw = (X1 - X0) / n;
    for (let g = 0; g <= 4; g++) { const y = Y0 - (Y0 - Y1) * g / 4; sv("line", { x1: X0, x2: X1, y1: y, y2: y, stroke: "rgba(157,123,255,.12)" }, svg); }
    const lo = H.edges[0], hi = H.edges[H.edges.length - 1];
    if (lo < 0 && hi > 0) { const zx = X0 + (X1 - X0) * (-lo) / (hi - lo); sv("line", { x1: zx, x2: zx, y1: Y1, y2: Y0, stroke: "#ff3d81", "stroke-dasharray": "3 3" }, svg); const tx = sv("text", { x: zx + 4, y: Y1 + 8 }, svg); tx.textContent = "₹0"; }
    H.today.forEach((c, i) => { const h = (Y0 - Y1) * c / max; const r = sv("rect", { x: X0 + i * bw + 1, y: Y0 - h, width: bw - 2, height: h, fill: "rgba(255,61,129,.18)", stroke: "#ff3d81", "stroke-width": 1 }, svg); if (!REDUCED) r.animate([{ transform: `translateY(${h}px) scaleY(0)` }, { transform: "none" }], { duration: 500, delay: i * 18, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }); });
    H.stockshock.forEach((c, i) => { const h = (Y0 - Y1) * c / max; const r = sv("rect", { x: X0 + i * bw + bw * 0.22, y: Y0 - h, width: bw * 0.56, height: h, fill: "#ffd21f" }, svg); r.style.transformOrigin = `0 ${Y0}px`; if (!REDUCED) r.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 600, delay: 80 + i * 18, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }); });
    [0, Math.floor(n / 2), n].forEach((i) => { const x = X0 + i * bw, tx = sv("text", { x, y: 204, "text-anchor": i === 0 ? "start" : i === n ? "end" : "middle" }, svg); tx.textContent = inr(H.edges[i]); });
    const lg = sv("text", { x: X1, y: 10, "text-anchor": "end" }, svg); lg.textContent = "■ STOCKSHOCK   □ TODAY'S RULE";
    const a = w.stockshock, b = w.today;
    $("#labMeta").textContent = `${w.destination.name} · ${w.scenarios} futures · demand ×${w.demand_mult}`;
    const k = $("#labKpis"); k.textContent = "";
    k.append(metric("Expected profit", inr(a.exp_profit), a.exp_profit >= b.exp_profit ? "good" : "bad", `today ${inr(b.exp_profit)}`, "var(--volt)"),
      metric("Bad week (P5)", inr(a.p5), a.p5 < 0 ? "bad" : "", `today ${inr(b.p5)}`, "var(--cyan)"),
      metric("Chance of a loss", a.prob_loss + "%", a.prob_loss > b.prob_loss ? "bad" : "good", `today ${b.prob_loss}%`, "var(--pink)"),
      metric("Worst 5% (avg)", inr(-a.cvar95), -a.cvar95 < 0 ? "bad" : "good", `today ${inr(-b.cvar95)}`, "var(--violet)"),
      metric("Demand served", a.served_pct + "%", "", `today ${b.served_pct}%`, "var(--good)"),
      metric("Pre-buy spend", inr(a.spend), "", `today ${inr(b.spend)}`, "var(--orange)"));
    $("#labNote").textContent = `Assumptions: ${w.assumptions.join(" · ")}. Metric definitions v${w.metrics_version}.`;
    ringAt($("#labKpis"), "v");
  }
  function renderBacktest(r) {
    const svg = $("#btEq"); svg.textContent = "";
    const A = r.equity.stockshock, B = r.equity.today, n = A.length; if (!n) return;
    const all = [0, ...A, ...B], mn = Math.min(...all), mx = Math.max(...all), X0 = 52, X1 = 548, Y0 = 186, Y1 = 14;
    const X = (i) => X0 + (X1 - X0) * (i + 1) / n, Y = (v) => Y0 - (Y0 - Y1) * (v - mn) / Math.max(1, mx - mn);
    for (let g = 0; g <= 4; g++) { const v = mn + (mx - mn) * g / 4, y = Y(v); sv("line", { x1: X0, x2: X1, y1: y, y2: y, stroke: "rgba(157,123,255,.12)" }, svg); const tx = sv("text", { x: X0 - 6, y: y + 3, "text-anchor": "end" }, svg); tx.textContent = inr(v); }
    // weekly excess bars
    const ex = r.weekly.stockshock.map((v, i) => v - r.weekly.today[i]), em = Math.max(1, ...ex.map(Math.abs));
    ex.forEach((v, i) => { const h = 26 * Math.abs(v) / em; sv("rect", { x: X(i) - 7, y: v >= 0 ? Y0 - h : Y0, width: 14, height: h, fill: v >= 0 ? "rgba(62,232,164,.5)" : "rgba(255,61,129,.6)" }, svg); });
    const path = (arr, col, w, dash) => { const d = "M" + X0 + "," + Y(0) + " " + arr.map((v, i) => `L${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" "); const p = sv("path", { d, fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash || "" }, svg); if (!REDUCED && !dash) { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 1100, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" }); } return p; };
    path(B, "#ff3d81", 1.6, "4 4"); path(A, "#ffd21f", 2.4);
    r.week_labels.forEach((w, i) => { if (i % 2) return; const tx = sv("text", { x: X(i), y: 204, "text-anchor": "middle" }, svg); tx.textContent = new Date(w + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }); });
    const m = r.metrics;
    $("#btMeta").textContent = `one window: ${r.destination.name} · ${r.weeks} weeks from ${r.start} (this time last year)`;
    const k = $("#btKpis"); k.textContent = "";
    k.append(metric("Win rate", m.win_rate + "%", m.win_rate >= 50 ? "good" : "bad", "weeks beating today's rule", "var(--volt)"),
      metric("Excess profit", inr(m.excess, true), m.excess >= 0 ? "good" : "bad", `${inr(m.total_stockshock)} vs ${inr(m.total_today)}`, "var(--good)"),
      metric("Sharpe (excess)", m.sharpe ?? "—", "", "annualised √52", "var(--cyan)"),
      metric("Sortino", m.sortino ?? "—", "", "downside only", "var(--cyan)"),
      metric("Max drawdown", inr(m.max_drawdown), "", `today ${inr(m.max_drawdown_today)}`, "var(--pink)"),
      metric("Profit factor", m.profit_factor ?? "∞", "", "gains ÷ shortfalls", "var(--violet)"),
      metric("Band coverage", m.band_coverage + "%", Math.abs(m.band_coverage - 80) <= 10 ? "good" : "bad", "actuals inside P10–P90 · target 80%", "var(--orange)"));
    $("#btNote").textContent = r.honest + (Math.abs(m.band_coverage - 80) > 10 ? ` Coverage is ${m.band_coverage}% vs the 80% target on this window: shown, not hidden.` : "");
  }

  /* ============================================================ LEDGER */
  async function loadLedger() {
    try {
      const s = await getJSON(API + "/ledger?limit=60"), c = s.counts || {};
      const cash = (s.balances.find((b) => b.account === "@tbo-cash") || { applied: 0, inflight: 0 });
      const k = $("#ldKpis"); k.textContent = "";
      k.append(metric("Confirmed", String(c.applied || 0), "good", "committed purchases", "var(--good)"), metric("On hold", String(c.inflight || 0), "", "inflight (cart)", "var(--volt)"),
        metric("Cancelled", String((c.void || 0) + (c.refunded || 0)), "", `${c.void || 0} voided · ${c.refunded || 0} refunded`, "var(--pink)"), metric("Cash committed", inr(-cash.applied), "", `${inr(-cash.inflight)} on hold`, "var(--cyan)"),
        metric("Chain", s.chain.ok ? "VERIFIED" : "BROKEN", s.chain.ok ? "good" : "bad", `${s.chain.entries} entries · Σ = ${s.chain.sum_paise} paise`, "var(--violet)"));
      const bal = $("#ldBal"); bal.textContent = "";
      s.balances.forEach((b) => { const tr = el("tr"); tr.append(el("td", null, b.account), el("td", "r", inr(b.applied)), el("td", "r", inr(b.inflight))); bal.appendChild(tr); });
      if (!s.balances.length) { const tr = el("tr"); const td = el("td", null, "No entries yet. Book a line in Flights, Hotels or Experiences."); td.colSpan = 3; tr.appendChild(td); bal.appendChild(tr); }
      $("#ldHead").textContent = "HEAD " + s.chain.head.slice(0, 16) + "…";
      const ch = $("#ldChain"); ch.textContent = ""; for (let i = 0; i < Math.min(120, s.chain.entries); i++) { const b = el("i", s.chain.broken_at && i + 1 >= s.chain.broken_at ? "bad" : ""); b.style.animationDelay = (i * 8) + "ms"; b.title = "entry " + (i + 1); ch.appendChild(b); }
      const tx = $("#ldTx"); tx.textContent = "";
      s.txns.forEach((x, i) => { const tr = el("tr"); tr.style.animationDelay = (i * 25) + "ms"; const st = el("span", "st " + (x.kind === "refund" ? "refund" : x.status), x.kind === "refund" ? "refund" : x.status);
        const td = el("td"); td.appendChild(st); tr.append(el("td", null, x.id), el("td", null, x.ref), el("td", null, x.kind), el("td", null, `${x.source} → ${x.destination}`), el("td", "r", inr(x.amount_inr)), td, el("td", null, new Date(x.created * 1000).toLocaleTimeString("en-GB"))); tx.appendChild(tr); });
      $("#ldCount").textContent = `${s.txns.length} latest · ${s.units}`;
    } catch (e) { $("#ldNote").textContent = "Ledger unavailable: is the backend running?"; }
  }
  $("#ldVerify").addEventListener("click", async (e) => {
    ringAt(e.currentTarget, "p");
    try { const v = await getJSON(API + "/ledger/verify"); $("#ldNote").textContent = v.ok ? `✓ Recomputed ${v.entries} SHA-256 links from genesis; every leg balances (Σ = 0 paise). Head ${v.head.slice(0, 24)}…` : `✗ Chain broken at entry ${v.broken_at} (Σ = ${v.sum_paise}).`; v.ok ? SND().confirm() : SND().error(); $$("#ldChain i").forEach((b, i) => b.animate([{ transform: "scale(1)" }, { transform: "scale(1.5)", background: "var(--good)" }, { transform: "scale(1)" }], { duration: 380, delay: i * 6 })); }
    catch (er) { $("#ldNote").textContent = "Verify failed: backend offline."; }
  });
  $("#ldRecon").addEventListener("click", async (e) => {
    ringAt(e.currentTarget, "v");
    try { const r = await post("ledger/reconcile", { orders: orders() }); $("#ldNote").textContent = `Reconciled: ${r.matched} matched · ${r.missing.length} missing in ledger · ${r.mismatch.length} state/amount mismatches · ${r.orphans.length} ledger-only.`; (r.missing.length || r.mismatch.length) ? SND().error() : SND().confirm(); if (r.missing.length) syncAll(); }
    catch (er) { $("#ldNote").textContent = "Reconcile failed: backend offline."; }
  });

  /* CSV export of the ledger (built client-side from the API; values quoted, formulas neutralised) */
  $("#ldCsv").addEventListener("click", async (e) => {
    ringAt(e.currentTarget, "v");
    try {
      const s = await getJSON(API + "/ledger?limit=500");
      const q = (v) => { let x = String(v ?? ""); if (/^[=+\-@]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
      const rows = [["txn", "order", "kind", "from", "to", "amount_inr", "status", "parent", "created_utc"]].concat(s.txns.map((x) => [x.id, x.ref, x.kind, x.source, x.destination, x.amount_inr.toFixed(2), x.status, x.parent || "", new Date(x.created * 1000).toISOString()]));
      const blob = new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `stockshock-ledger-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      $("#ldNote").textContent = `Exported ${s.txns.length} transactions · chain ${s.chain.ok ? "verified" : "BROKEN"} · head ${s.chain.head.slice(0, 16)}…`; SND().confirm();
    } catch (er) { $("#ldNote").textContent = "Export failed: backend offline."; SND().error(); }
  });
  /* copy the overview brief */
  const copyB = $("#ovCopy");
  if (copyB) copyB.addEventListener("click", async () => { const txt = $("#ovBrief").textContent; try { await navigator.clipboard.writeText("STOCKSHOCK · " + txt); copyB.textContent = "✓"; } catch (er) { copyB.textContent = "✗"; } SND().tick(); setTimeout(() => (copyB.textContent = t("ov.copy")), 1400); });

  /* ---------- order book -> ledger: hold on add, commit on confirm, void/refund on cancel (idempotent, queued) */
  const orders = () => { try { return JSON.parse(localStorage.getItem("ss_orders") || "[]"); } catch (e) { return []; } };
  let q = Promise.resolve(); const enqueue = (fn) => (q = q.then(fn).catch(() => {}));
  const holdBody = (o) => ({ idem: `hold:${o.id}`, ref: o.id, amount_inr: Math.max(1, Math.round(o.total || 0)), kind: o.kind || o.mod, where: String(o.where || "").split("·").pop().split(",")[0].trim().slice(0, 40), item: o.item, week: o.week, units: o.qty, mod: o.mod });
  function syncOrder(o, prev) {
    enqueue(() => post("ledger/hold", holdBody(o)));
    if (o.status === "confirmed" && (!prev || prev.status !== "confirmed")) { enqueue(() => post("ledger/commit", { ref: o.id })); if ($("#lvAuto").checked) alertConfirmed(o); }
    if (o.status === "cancelled" && (!prev || prev.status !== "cancelled")) enqueue(() => post("ledger/cancel", { ref: o.id }));
  }
  function syncAll() { orders().forEach((o) => syncOrder(o, null)); enqueue(() => { if (modNow() === "ledger") loadLedger(); }); }
  {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      let before = null; if (this === localStorage && k === "ss_orders") before = orders();
      const r = set.apply(this, arguments);
      if (before) {
        const old = Object.fromEntries(before.map((o) => [o.id, o]));
        orders().forEach((o) => { const p = old[o.id]; if (!p || p.status !== o.status) syncOrder(o, p); });
        enqueue(() => { if (modNow() === "ledger") loadLedger(); });
      }
      return r;
    };
  }
  setTimeout(syncAll, 1500);    // self-heal: anything booked while the backend was down gets posted now

  /* ============================================================ LIVE & ALERTS */
  const live = { sel: { dest: "goa", name: "Goa", cc: "IN", lat: 15.3, lon: 74.12 }, sig: "" };
  citySearch($("#lvSearch"), $("#lvSug"), (r) => { live.sel = selOf(r); loadLive(); });
  async function loadLive(again) {
    again = again === true;
    $("#lvCity").textContent = live.sel.name; $("#lvSrc").textContent = "…";
    const wx = $("#lvWx"); const tok = (live.tok = (live.tok || 0) + 1);
    try {
      const d = await getJSON(`${API}/live?lat=${live.sel.lat}&lon=${live.sel.lon}&cc=${live.sel.cc || ""}${live.sel.city ? "&city=" + encodeURIComponent(live.sel.city) : ""}`);
      if (tok !== live.tok) return;              // a newer load started while this one waited: let it draw, so nothing shows twice
      wx.textContent = ""; $("#lvFx").textContent = "";
      const w = d.weather;
      if (w.status === "unavailable") { $("#lvSrc").textContent = "WEATHER UNAVAILABLE"; $("#lvNote").textContent = t("v.offline", { city: live.sel.name }) + ` (${w.reason})`; }
      else {
        $("#lvSrc").textContent = `${w.source}${w.cached ? " · cached" : " · live"}${w.stale ? " · stale" : ""}`; $("#lvNote").textContent = w.note;
        w.days.forEach((x, i) => { const c = el("div"); c.style.animationDelay = (i * 60) + "ms"; c.append(el("span", null, new Date(x.date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })), el("b", null, Math.round(x.tmax) + "°"), el("span", null, `${x.label} · ${x.rain_pct ?? 0}%`)); const bar = el("em"); bar.style.setProperty("--r", (x.rain_pct || 0) + "%"); c.appendChild(bar); wx.appendChild(c); });
      }
      const f = d.fx;
      $("#lvFx").append(f.status === "unavailable" ? metric("FX · INR → " + f.currency, "UNAVAILABLE", "bad", "offline or blocked; plans are in ₹ so nothing breaks", "var(--pink)")
        : metric(`1 ${f.currency}`, "₹" + f.inr_per_unit, "", `${f.source}${f.stale ? " · stale" : ""}`, "var(--cyan)"),
        f.status === "unavailable" ? metric("Source", "open.er-api.com", "", "no key needed", "var(--violet)") : metric("₹1", `${(f.per_inr || 0).toFixed(4)} ${f.currency}`, "", f.updated || "", "var(--violet)"));
      // a cold server or a blip on a feed: ask once more a few seconds later before settling on 'unavailable'
      if (!again && (w.status === "unavailable" || f.status === "unavailable")) { const sel = live.sel; setTimeout(() => { if (live.sel === sel) loadLive(true); }, 3500); }
    } catch (e) { if (tok !== live.tok) return; wx.textContent = ""; $("#lvFx").textContent = ""; $("#lvSrc").textContent = "ENGINE OFFLINE"; if (!again) { const sel = live.sel; setTimeout(() => { if (live.sel === sel) loadLive(true); }, 3500); } }
    loadOutbox();
  }
  async function loadOutbox() {
    try {
      const s = await getJSON(API + "/notify/status");
      const sig = JSON.stringify([s.channels, s.rows.map((r) => [r.id, r.status, r.attempts])]); if (sig === live.sig) return; live.sig = sig;
      const ch = $("#lvCh"); ch.textContent = ""; Object.entries(s.channels).forEach(([k, v]) => ch.appendChild(el("span", v ? "on" : "off", `${v ? "●" : "○"} ${k}${v ? "" : " · no keys"}`)));
      const tb = $("#lvOut"); tb.textContent = "";
      s.rows.forEach((r) => { const tr = el("tr"); const td = el("td"); td.appendChild(el("span", "st " + r.status, r.status === "skipped_no_keys" ? "no keys" : r.status.replace(/_/g, " "))); tr.append(el("td", null, "#" + r.id), el("td", null, String(r.event).replace(/\./g, ".\u200b")), el("td", null, r.channel), el("td", null, r.target || "—"), td, el("td", "r", String(r.attempts))); tr.title = r.last_error || r.text || ""; tb.appendChild(tr); });
      if (!s.rows.length) { const tr = el("tr"); const td = el("td", null, "Outbox empty. Send a test alert."); td.colSpan = 6; tr.appendChild(td); tb.appendChild(tr); }
    } catch (e) { /* backend offline: keep last view */ }
  }
  const alertTo = () => { const to = {}; const p = $("#lvPhone").value.trim(), m = $("#lvEmail").value.trim(); if (p) { to.sms = p; to.whatsapp = p; } if (m) to.email = m; return to; };
  try { const s = JSON.parse(localStorage.getItem("ss_alert") || "{}"); $("#lvPhone").value = s.phone || ""; $("#lvEmail").value = s.email || ""; $("#lvAuto").checked = !!s.auto; } catch (e) {}
  const saveAlert = () => { try { localStorage.setItem("ss_alert", JSON.stringify({ phone: $("#lvPhone").value.trim(), email: $("#lvEmail").value.trim(), auto: $("#lvAuto").checked })); } catch (e) {} };
  ["#lvPhone", "#lvEmail", "#lvAuto"].forEach((s) => $(s).addEventListener("change", saveAlert));
  async function sendAlert(event, text, data) {
    try { const r = await post("notify", { event, text, data }); const on = (r.sent_to || []).length > 0; $("#lvAlNote").textContent = r.note ? r.note : on ? `Queued #${r.queued.join(", #")} to your verified ${r.sent_to.join(", ")}: delivering with retries.` : t("v.alertNoKeys"); SND().confirm(); }
    catch (e) { $("#lvAlNote").textContent = e && (e.error || e.detail) ? (e.error || e.detail) : "Backend offline: alert not queued."; SND().error(); }
    live.sig = ""; setTimeout(loadOutbox, 400); setTimeout(loadOutbox, 2500);
  }
  $("#lvTest").addEventListener("click", (e) => { ringAt(e.currentTarget, "v"); sendAlert("test", `Test alert from STOCKSHOCK for ${live.sel.name}.`, { city: live.sel.name }); });
  function alertConfirmed(o) { sendAlert("order.confirmed", `Confirmed ${o.qty} ${o.unit || ""} · ${o.item} · ${o.where} · week of ${o.week} · ${inr(o.total)}`, { order: o.id, total: o.total }); }
  setInterval(() => { if (modNow() === "live" && !document.hidden) loadOutbox(); }, 5000);

  /* ============================================================ routing + motion */
  addEventListener("ss:module", (e) => {
    const m = e.detail.mod;
    const rail = $(`.rail nav a[data-mod="${m}"]`); ringAt(rail, m === "lab" ? "v" : m === "ledger" ? "p" : "");
    if (m === "lab") {
      const h = handoff("lab"); let extra = null; try { extra = JSON.parse(sessionStorage.getItem("ss_lab") || "null"); sessionStorage.removeItem("ss_lab"); } catch (er) {}
      const s = (extra && extra.sel) || (h && h.sel);
      if (s) { lab.sel = s; $("#labCity").value = s.name; }
      if (extra && extra.kind) { const kv = { hotel: "hotel", flight: "flight", exp: "activity,transfer" }[extra.kind] || "hotel"; lab.kinds = kv; $$("#labKind button").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === kv)); }
      if (extra && extra.shock != null) { const i = $("#labShock"); i.value = Math.max(-50, Math.min(50, extra.shock)); i.dispatchEvent(new Event("input")); }
      loadLab(true);
    }
    if (m === "ledger") loadLedger();
    if (m === "live") { const h = handoff("live"); if (h && h.sel) { live.sel = { ...live.sel, ...h.sel }; if (h.sel.lat == null) { getJSON(`${API}/search?q=${encodeURIComponent(h.sel.name)}&limit=1`).then((r) => { const x = r.results && r.results[0]; if (x) live.sel = selOf(x); loadLive(); }).catch(loadLive); return; } } loadLive(); }
    SND().module(["overview", "radar", "portfolio", "flights", "hotels", "experiences", "orders", "lab", "ledger", "live"].indexOf(m));
  });
  // app.js may have routed before this script loaded
  setTimeout(() => { const m = modNow(); if (["lab", "ledger", "live"].includes(m)) dispatchEvent(new CustomEvent("ss:module", { detail: { mod: m } })); }, 0);
})();
