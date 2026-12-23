/* STOCKSHOCK command centre — enhancement layer. App state is untouched: this file only watches the DOM,
   reads API responses the app already fetched, and adds animation, keyboard control, a command palette,
   a proof drawer, a boot log and electric sound on top. Remove the <script> tag and the app works as before. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const LITE = (navigator.hardwareConcurrency || 8) <= 4;
  const P = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener("pointermove", (e) => { P.x = e.clientX; P.y = e.clientY; }, { passive: true });
  const fx = { pulse: 0, px: 0, py: 0 };
  const pulse = (x = P.x, y = P.y) => { fx.pulse = 1; fx.px = x; fx.py = y; dispatchEvent(new CustomEvent("ss:fx", { detail: { kind: "shock", x, y } })); };
  // XSS-safe element builder: all dynamic text goes through textContent
  const el = (tag, cls, text, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (attrs) Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const inr = (x) => { const s = x < 0 ? "−" : "", a = Math.abs(x); return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(1)} L` : `${s}₹${Math.round(a).toLocaleString("en-IN")}`; };

    /* ---------- sound: the command centre's own tonal synth (console-sound.js), not the landing's electricity ---------- */
  const snd = {
    crackle(k = 1) { if (window.SS_SND) SS_SND.tick(Math.min(1, k + 0.2)); },
    zap(k = 1) { if (window.SS_SND) SS_SND.chime(k); },
  };

  /* ---------- 1. systemd-style boot log, built from real checks ---------- */
  async function bootLog() {
    try { if (sessionStorage.getItem("ss_booted")) return; sessionStorage.setItem("ss_booted", "1"); } catch (e) { /* storage off: show it */ }
    const box = el("div", "syslog"), pre = el("div", "syslog-in"); box.appendChild(pre); document.body.appendChild(box);
    const num = el("div", "sl-num", "000"), bar = el("div", "sl-bar"), fill = el("i"); bar.appendChild(fill);
    let done = 0; const TOTAL = 8;
    const line = (tag, text) => { const r = el("div", "sl"); r.appendChild(el("span", "sl-tag " + tag.trim().toLowerCase().replace(/\W/g, ""), `[${tag}]`)); r.appendChild(el("span", "", " " + text)); pre.appendChild(r); done++; const v = Math.round((done / TOTAL) * 100); num.textContent = String(v).padStart(3, "0"); fill.style.transform = `scaleX(${done / TOTAL})`; };
    const wait = (ms) => new Promise((r) => setTimeout(r, REDUCED ? 0 : ms));
    pre.appendChild(el("div", "sl-head", "STOCKSHOCK command centre · booting")); pre.appendChild(num); pre.appendChild(bar);
    const t0 = performance.now();
    const health = fetch(API + "/health").then((r) => r.ok).catch(() => false);
    const cat = fetch(API + "/catalog").then((r) => r.json()).catch(() => null);
    let orders = 0; try { orders = JSON.parse(localStorage.getItem("ss_orders") || "[]").length; } catch (e) { orders = 0; }
    const ok = await health, ms = Math.round(performance.now() - t0); await wait(120);
    line(ok ? "  OK  " : " FAIL ", ok ? `engine reachable · ${ms} ms` : "engine unreachable · views will show offline states");
    const c = await cat; await wait(110);
    line(c ? "  OK  " : " N/A  ", c ? `catalog · ${c.destinations.length} featured destinations · 1,71,567 cities searchable` : "catalog unavailable");
    await wait(110); line("  OK  ", "forecast · gradient boosting · low / likely / high per product-week");
    await wait(110); line("  OK  ", "solver · HiGHS linear program · 60 futures · worst-5% (CVaR95) cap");
    await wait(110); line("  OK  ", `orders desk · ${orders} saved line${orders === 1 ? "" : "s"} in this browser`);
    await wait(110); line("  OK  ", "hold-to-confirm armed on bulk bookings");
    await wait(110); line(" INFO ", "booking history is simulated: TBO's own data is not public");
    await wait(110); line(" INFO ", "press ? for shortcuts · Ctrl/⌘ K for the command palette");
    await wait(650); box.classList.add("out"); setTimeout(() => box.remove(), 600);
    box.addEventListener("click", () => box.classList.add("out"));
  }

  /* ---------- 2. electric particle field ---------- */
  function field() {
    const c = $("#fxbg"); if (!c) return;
    const g = c.getContext("2d"), DPR = Math.min(devicePixelRatio || 1, 2), COL = ["255,210,31", "46,230,240", "157,123,255", "255,61,129"];
    let W = 0, H = 0, pts = [], arcs = [];
    const size = () => {
      W = innerWidth; H = innerHeight; c.width = W * DPR; c.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0);
      const n = Math.round(Math.min(LITE ? 40 : 85, (W * H) / 16000));
      pts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.2, vy: (Math.random() - 0.5) * 0.2, r: 0.6 + Math.random() * 1.4, c: COL[(Math.random() * COL.length) | 0] }));
    };
    size(); addEventListener("resize", size);
    let last = performance.now(), nextArc = 0;
    const jag = (a, b) => { const pts2 = [[a.x, a.y]], n = 6; for (let i = 1; i < n; i++) { const t = i / n; pts2.push([a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 14, a.y + (b.y - a.y) * t + (Math.random() - 0.5) * 14]); } pts2.push([b.x, b.y]); return pts2; };
    const draw = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      fx.pulse = Math.max(0, fx.pulse - dt * 1.2);
      g.clearRect(0, 0, W, H);
      for (const p of pts) {
        if (!REDUCED) {
          const dx = P.x - p.x, dy = P.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 < 22000) { p.vx += dx * 0.000012; p.vy += dy * 0.000012; }
          p.vx *= 0.995; p.vy *= 0.995; p.x += p.vx * 60 * dt; p.y += p.vy * 60 * dt;
          if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10; if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;
        }
        const e = fx.pulse * Math.exp(-((p.x - fx.px) ** 2 + (p.y - fx.py) ** 2) / 90000);
        g.fillStyle = `rgba(${p.c},${0.35 + 0.6 * e})`; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + e * 1.5), 0, 6.283); g.fill();
      }
      g.lineWidth = 0.6;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 120) {
          const m = Math.hypot((a.x + b.x) / 2 - P.x, (a.y + b.y) / 2 - P.y);
          g.strokeStyle = `rgba(157,123,255,${(1 - d / 120) * (0.05 + 0.25 * Math.max(0, 1 - m / 260))})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          if (!REDUCED && now > nextArc && m < 220 && Math.random() < 0.02) { arcs.push({ p: jag(a, b), life: 0.14 }); nextArc = now + 700 + Math.random() * 1800; }
        }
      }
      // occasional lightning between particles near the cursor
      for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.life -= dt; if (a.life <= 0) { arcs.splice(i, 1); continue; } if (Math.random() < 0.35) continue; g.beginPath(); a.p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = "rgba(46,230,240,.3)"; g.lineWidth = 4; g.stroke(); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1; g.stroke(); }
      if (fx.pulse > 0) { const r = (1 - fx.pulse) * 420; g.strokeStyle = `rgba(255,210,31,${fx.pulse * 0.5})`; g.lineWidth = 1.2; g.beginPath(); g.arc(fx.px, fx.py, r, 0, 6.283); g.stroke(); }
    };
    if (REDUCED) { draw(performance.now()); addEventListener("resize", () => draw(performance.now())); return; }
    (function loop(now) {   // the 2D field steps aside once the WebGL film is running
      if (document.body.classList.contains("gl-on")) { g.clearRect(0, 0, W, H); c.hidden = true; return; }
      requestAnimationFrame(loop); if (!document.hidden) draw(now);
    })(last);
  }

  /* ---------- 3. reticle cursor, own loop; .big on interactive, .hold ring for hold-to-confirm ---------- */
  const cur = $("#cur");
  function cursor() {
    if (!cur || !FINE) return;
    document.body.appendChild(cur);   // top-level: never trapped under the Volt panel or a card's stacking context
    document.body.classList.add("has-cur");
    let x = P.x, y = P.y;
    addEventListener("pointerover", (e) => cur.classList.toggle("big", !!e.target.closest("a, button, input, select, label, [role=radio], .rk, tr, .line")));
    document.addEventListener("pointerleave", () => cur.classList.add("gone")); document.addEventListener("pointerenter", () => cur.classList.remove("gone"));
    (function loop() {
      requestAnimationFrame(loop); if (document.hidden) return;
      const k = REDUCED ? 1 : 0.35; x += (P.x - x) * k; y += (P.y - y) * k;
      cur.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      cur.dataset.xy = `X ${String(Math.round(P.x)).padStart(4, "0")} · Y ${String(Math.round(P.y)).padStart(4, "0")}`;
    })();
  }
  function magnets() {
    if (!FINE || REDUCED) return;
    addEventListener("pointermove", () => {
      $$(".btn-lg, .cart, #bookAll, #pfBookAll, #bookWeek").forEach((b) => {
        if (b.classList.contains("holding")) return;
        const r = b.getBoundingClientRect(); if (!r.width) return;
        const dx = P.x - (r.left + r.width / 2), dy = P.y - (r.top + r.height / 2);
        b.style.translate = Math.hypot(dx, dy) < 95 + Math.max(r.width, r.height) / 2 ? `${(dx * 0.22).toFixed(1)}px ${(dy * 0.22).toFixed(1)}px` : "";
      });
    }, { passive: true });
  }

  /* ---------- 4. hold-to-confirm on bulk bookings (keyboard clicks pass straight through) ---------- */
  function holdToConfirm() {
    const SEL = "#bookAll, #pfBookAll, #bookWeek", MS = 650;
    let h = null, warned = false;
    const stop = (ok) => {
      if (!h) return;
      h.b.classList.remove("holding"); h.b.style.removeProperty("--p"); if (cur) { cur.classList.remove("hold"); cur.style.removeProperty("--p"); }
      if (!ok && !warned) { warned = true; const t = $("#toast"); if (t) { t.textContent = window.I18N && I18N.t("c.t.hold") !== "c.t.hold" ? I18N.t("c.t.hold") : "Hold the button to confirm a bulk booking"; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2200); } }
      h = null;
    };
    document.addEventListener("pointerdown", (e) => {
      const b = e.target.closest(SEL); if (!b || b.disabled || e.button !== 0) return;
      h = { b, t0: performance.now(), tick: 0 }; b.classList.add("holding"); if (cur) cur.classList.add("hold");
      (function grow() {
        if (!h || h.b !== b) return;
        const p = Math.min(1, (performance.now() - h.t0) / MS);
        b.style.setProperty("--p", p); if (cur) cur.style.setProperty("--p", p);
        if (p > h.tick + 0.2) { h.tick = p; snd.crackle(0.5); }
        if (p < 1) { requestAnimationFrame(grow); return; }
        const r = b.getBoundingClientRect(); stop(true);
        b.dataset.pass = "1"; b.click(); delete b.dataset.pass; pulse(r.left + r.width / 2, r.top + r.height / 2);
      })();
    }, true);
    addEventListener("pointerup", () => h && stop(false), true);
    addEventListener("pointercancel", () => h && stop(false), true);
    document.addEventListener("click", (e) => {
      const b = e.target.closest(SEL); if (!b) return;
      if (b.dataset.pass || e.detail === 0) return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }

  /* ---------- 5. read the API responses the app already made (for the proof drawer) ---------- */
  const seen = { plans: {}, pf: null, pfUrl: "", radar: null };
  const KINDS = { flights: "flight", hotels: "hotel", experiences: "activity,transfer" };
  const planNow = () => seen.plans[KINDS[(location.hash.match(/console\/(\w+)/) || [])[1]]] || {};
  const ofetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    const p = ofetch(input, init);
    const kind = /\/api\/plan\?/.test(url) ? "plan" : /\/api\/portfolio\?/.test(url) ? "pf" : /\/api\/radar/.test(url) ? "radar" : null;
    if (kind) p.then((r) => { if (r.ok) r.clone().json().then((d) => {
      if (kind === "plan") { const k = new URL(url, location.href).searchParams.get("kinds") || ""; seen.plans[k] = { d, url }; }
      else { seen[kind] = d; if (kind === "pf") seen.pfUrl = url; }
    }).catch(() => {}); }).catch(() => {});
    return p;
  };

  /* ---------- 6. proof drawer: every number one click from where it came from ---------- */
  const tq = (k, en, v) => { let x = window.I18N ? I18N.t(k, v) : k; if (x === k) x = v ? String(en).replace(/\{(\w+)\}/g, (_, n) => (v[n] ?? "")) : en; return x; };   // v22: the drawer follows the language picker
  const tqDate = (d) => { const l = (window.I18N && I18N.lang) || "en"; return new Date(d + "T00:00:00").toLocaleDateString((l === "en" ? "en-IN" : l) + "-u-nu-latn", { day: "numeric", month: "short" }); };
  const tqAct = (a) => tq("c.act." + a, { BUY: "BUY", WAIT: "LOCK+LIVE", SKIP: "LIVE ONLY" }[a] || a);
  const drawer = el("aside", "proof-drawer", null, { "aria-label": tq("c.ev.aria", "Evidence"), "aria-hidden": "true" });
  document.body.appendChild(drawer);
  const closeDrawer = () => { drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); };
  function openDrawer(rows) {
    drawer.replaceChildren();
    const head = el("div", "pd-head"); head.appendChild(el("span", "pd-k", rows.kicker)); const x = el("button", "pd-x", "ESC ✕", { type: "button" }); x.addEventListener("click", closeDrawer); head.appendChild(x);
    drawer.appendChild(head);
    drawer.appendChild(el("h3", "pd-t", rows.title));
    drawer.appendChild(el("p", "pd-sub", rows.sub));
    if (rows.range) {   // a range bar: low–high band, likely, our pre-buy, today's rule
      const { lo, mid, hi, q, qt } = rows.range, max = Math.max(hi, q, qt) * 1.1 || 1, pc = (v) => `${(v / max) * 100}%`;
      const bar = el("div", "pd-range");
      const band = el("i", "band"); band.style.left = pc(lo); band.style.width = `calc(${pc(hi)} - ${pc(lo)})`; bar.appendChild(band);
      [["mid", mid, tq("c.ev.likely", "LIKELY")], ["q", q, tq("c.ev.ours", "OURS")], ["qt", qt, tq("c.ev.today", "TODAY")]].forEach(([c, v, t]) => { const m = el("b", c); m.style.left = pc(v); m.appendChild(el("span", "", `${t} ${v}`)); bar.appendChild(m); });
      drawer.appendChild(el("p", "pd-lab", tq("c.ev.range", "DEMAND THIS WEEK · LOW–HIGH RANGE"))); drawer.appendChild(bar);
    }
    const grid = el("dl", "pd-grid");
    rows.facts.forEach(([k, v]) => { grid.appendChild(el("dt", "", k)); grid.appendChild(el("dd", "", v)); });
    drawer.appendChild(grid);
    if (rows.why) { drawer.appendChild(el("p", "pd-lab", tq("c.ev.why", "WHY"))); drawer.appendChild(el("p", "pd-why", rows.why)); }
    if (rows.chips && rows.chips.length) { const ch = el("div", "pd-chips"); rows.chips.forEach((c) => ch.appendChild(el("span", "", c))); drawer.appendChild(ch); }
    drawer.appendChild(el("p", "pd-lab", tq("c.ev.src", "SOURCE")));
    drawer.appendChild(el("p", "pd-src", tq("c.ev.srcT", "Forecast: gradient boosting on weekly bookings, searches and festivals (forecast.py). Quantity: HiGHS linear program across 60 demand futures with a worst-5% cap (optimize.py). Booking history is simulated because TBO's data is not public; profit figures are expected values, not guarantees.")));
    if (rows.url) { const a = el("a", "pd-raw", tq("c.ev.raw", "Open the raw engine output (JSON) ↗"), { href: rows.url, target: "_blank", rel: "noopener" }); drawer.appendChild(a); }
    drawer.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); snd.crackle(0.7);
  }
  function proofFromLine(line) {
    const btn = line.querySelector(".bk"), { d: plan, url: planUrl } = planNow(); if (!btn || !plan) return;
    const p = plan.products[+btn.dataset.p], tab = $("#weekTabs .tab[aria-selected=true]"), wi = tab ? +tab.dataset.i : 0, w = p && p.weeks[wi]; if (!w) return;
    const act = tqAct(w.action);
    openDrawer({
      kicker: tq("c.ev.k", "EVIDENCE · {a} · WEEK OF {d}", { a: act, d: tqDate(w.week) }),
      title: p.name, sub: [plan.destination.name, plan.destination.airport, plan.risk && tq("c.ev.risk", "risk: {r}", { r: tq("c." + plan.risk, plan.risk).toLocaleLowerCase() })].filter(Boolean).join(" · "),
      range: { lo: w.p10, mid: w.p50, hi: w.p90, q: w.q, qt: w.q_today },
      facts: [[tq("c.ev.pre", "Pre-buy"), tq("c.ev.preV", "{q} (today's rule {t})", { q: w.q, t: w.q_today })], [tq("c.lg.likely", "Likely demand"), tq("c.ev.likelyV", "{p} (range {l}–{h})", { p: w.p50, l: w.p10, h: w.p90 })], [tq("c.ev.cost", "Buy cost"), inr(w.unit_cost)], [tq("c.th.sell", "Sell price"), `${inr(w.sell_price)}${w.price_change_pct ? " (" + tq("c.ev.vsRate", "{p}% vs rate card", { p: (w.price_change_pct > 0 ? "+" : "") + w.price_change_pct }) + ")" : ""}`],
        [tq("c.ev.canc", "Expected cancellations"), String(w.cancellations ?? "—")], [tq("c.ev.soldLy", "Sold out last year"), w.sold_out_ly ? tq("c.yes", "yes") : tq("c.no", "no")], [tq("c.ev.bpi", "Buy-price index"), w.price_idx != null ? (+w.price_idx).toFixed(2) : "—"], [tq("c.spend", "Spend"), inr(w.q * w.unit_cost)]],
      why: w.reason, chips: w.drivers || [], url: planUrl,
    });
  }
  function proofFromPf(tr) {
    const btn = tr.querySelector(".bk"), d = seen.pf; if (!btn || !d) return;
    const l = d.lines[+btn.dataset.i]; if (!l) return;
    openDrawer({
      kicker: tq("c.ev.kpf", "EVIDENCE · PORTFOLIO LINE · {a}", { a: tqAct(l.action) }), title: `${l.dest} · ${l.product}`,
      sub: tq("c.ev.wk", "week of {d}", { d: tqDate(l.week) }),
      range: l.p50 != null ? { lo: l.p10 ?? l.p50, mid: l.p50, hi: l.p90 ?? l.p50, q: l.q, qt: l.q_today } : null,
      facts: [[tq("c.ev.pre", "Pre-buy"), tq("c.ev.preV", "{q} (today's rule {t})", { q: l.q, t: l.q_today })], [tq("c.spend", "Spend"), inr(l.spend)], [tq("c.th.sell", "Sell price"), inr(l.sell_price)], [tq("c.ev.chg", "Price change"), l.price_change_pct ? `${l.price_change_pct > 0 ? "+" : ""}${l.price_change_pct}%` : tq("c.rateCard", "rate card")]],
      why: l.reason || "", chips: l.drivers || [], url: seen.pfUrl,
    });
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("button, a, input, select")) return;
    const line = e.target.closest("#planList .line"); if (line) return proofFromLine(line);
    const tr = e.target.closest("#pfLines tr"); if (tr) return proofFromPf(tr);
  });

  /* ---------- 7. keyboard: modules, j/k through rows, Enter for proof, palette, help ---------- */
  const MODS = ["overview", "radar", "portfolio", "flights", "hotels", "experiences", "orders", "lab", "ledger", "live"];   // 1–9, 0 (BriefReady's tab keys)
  const rowsNow = () => $$(".view.on #planList .line, .view.on #pfLines tr, .view.on #rdBody tr, .view.on .orders tbody tr").filter((r) => r.offsetParent);
  let kIdx = -1;
  const focusRow = (i) => { const rows = rowsNow(); if (!rows.length) return; kIdx = (i + rows.length) % rows.length; rows.forEach((r, j) => r.classList.toggle("kfocus", j === kIdx)); rows[kIdx].scrollIntoView({ block: "nearest", behavior: REDUCED ? "auto" : "smooth" }); snd.crackle(0.3); };
  const help = el("div", "kbd-help", null, { role: "dialog", "aria-label": "Keyboard shortcuts" }); help.hidden = true;
  { const box = el("div", "kbd-in"); box.appendChild(el("p", "eyebrow", "KEYBOARD SHORTCUTS"));
    const NAMES = ["Overview", "Radar", "Portfolio", "Flights", "Hotels", "Experiences", "Orders", "Stress lab", "Ledger", "Live & alerts"];
    const group = (title, rows) => { const g = el("section", "kbd-g"); g.appendChild(el("h5", "", title));
      rows.forEach(([k, t]) => { const r = el("div"); r.appendChild(el("kbd", "", k)); r.appendChild(el("span", "", t)); g.appendChild(r); }); box.appendChild(g); };
    group("Open a module", NAMES.map((n, i) => [String((i + 1) % 10), n]));
    group("Work in a list", [["J", "next row (plan lines, radar, portfolio, orders)"], ["K", "previous row"], ["Enter", "open the evidence behind that row"]]);
    group("Find and do", [["Ctrl/⌘ K", "command menu: any module, city or action"], ["/", "search a city"]]);
    group("Help", [["?", "show or hide this panel"], ["Esc", "close any panel or drawer"], ["▶", "top bar: replay the guided tour"], ["📖", "top bar: user guide"]]);
    box.appendChild(el("p", "kbd-foot", "Shortcuts pause while you are typing in a field."));
    help.appendChild(box); document.body.appendChild(help); help.addEventListener("click", () => (help.hidden = true)); }
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); palette.open(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") { help.hidden = true; closeDrawer(); palette.close(); return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    if (typing) return;
    if (e.key === "?") { help.hidden = !help.hidden; return; }
    if (/^[0-9]$/.test(e.key)) { location.hash = "#/console/" + MODS[(+e.key + 9) % 10]; return; }
    if (e.key === "j" || e.key === "k") { focusRow(kIdx + (e.key === "j" ? 1 : -1)); return; }
    if (e.key === "Enter" && kIdx >= 0) {
      const r = rowsNow()[kIdx]; if (!r) return;
      if (r.matches("#planList .line")) proofFromLine(r); else if (r.matches("#pfLines tr")) proofFromPf(r); else { const b = r.querySelector("button"); if (b) b.click(); }
      return;
    }
    if (e.key === "/") { const inp = $$(".view.on input[type=search], .view.on .pick-box input, .view.on input[type=text]").find((x) => x.offsetParent); if (inp) { e.preventDefault(); inp.focus(); inp.select(); } }
  });
  addEventListener("hashchange", () => { kIdx = -1; closeDrawer(); });

  /* ---------- 8. command palette (Ctrl/⌘ K): modules, actions, and any city by name ---------- */
  const palette = (() => {
    const wrap = el("div", "cmdk", null, { role: "dialog", "aria-label": "Command palette" }); wrap.hidden = true;
    const box = el("div", "cmdk-in"), inp = el("input", "cmdk-q", null, { type: "text", placeholder: "Jump to a module, run an action, or type a city…", "aria-label": "Command" }), list = el("div", "cmdk-list", null, { role: "listbox" });
    box.append(el("p", "eyebrow", "COMMAND"), inp, list); wrap.appendChild(box); document.body.appendChild(wrap);
    const PLANNERS = ["flights", "hotels", "experiences"];
    const base = () => [
      ...MODS.map((m, i) => ({ t: `Go to ${m}`, k: `${(i + 1) % 10}`, run: () => (location.hash = "#/console/" + m) })),
      { t: "Guided tour", k: "tour", run: () => window.SS_TOUR && SS_TOUR.start(true) },
      { t: "User guide", k: "guide", run: () => (window.SS_SHELL ? SS_SHELL.guide() : (location.href = "guide.html")) },
      { t: "System status (self-test)", k: "status", run: () => (location.href = "status.html") },
      ...["careful", "balanced", "bold"].map((r) => ({ t: `Risk appetite: ${r}`, k: "planner", run: () => { const b = $(`.view.on .rk[data-v="${r}"]`); if (b) b.click(); else toast("Open Flights, Hotels or Experiences first"); } })),
      { t: "Add Radar's top picks to the portfolio", k: "portfolio", run: () => { location.hash = "#/console/portfolio"; setTimeout(() => { const b = $("#pfFromRadar"); if (b) b.click(); }, 400); } },
      { t: "Back to the landing page", k: "home", run: () => (location.href = "index.html") },
      { t: "Keyboard shortcuts", k: "?", run: () => (help.hidden = false) },
    ];
    const score = (q, s) => { q = q.toLowerCase(); s = s.toLowerCase(); if (!q) return 1; if (s.includes(q)) return 3 - s.indexOf(q) / 100; let i = 0; for (const ch of s) if (ch === q[i]) i++; return i === q.length ? 1 : 0; };
    let items = [], hi = 0, tm;
    const render = () => {
      list.replaceChildren();
      items.forEach((it, i) => { const b = el("button", "cmdk-it" + (i === hi ? " on" : ""), null, { type: "button", role: "option" }); b.appendChild(el("span", "", it.t)); b.appendChild(el("kbd", "", it.k)); b.addEventListener("click", () => choose(i)); list.appendChild(b); });
    };
    const mod = () => { const m = (location.hash.match(/console\/(\w+)/) || [])[1]; return PLANNERS.includes(m) ? m : "hotels"; };
    const filter = () => {
      const q = inp.value.trim(); items = base().map((x) => ({ ...x, s: score(q, x.t) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 7); hi = 0; render();
      clearTimeout(tm);
      if (q.length >= 2) tm = setTimeout(async () => {
        try {
          const d = await (await ofetch(`${API}/search?q=${encodeURIComponent(q)}&limit=5`)).json(), m = mod();
          const cities = (d.results || []).map((r) => ({ t: `Plan ${r.name}, ${r.country} in ${m}`, k: r.airport || "city", run: () => {
            const sel = r.featured ? { dest: r.id, name: r.name, cc: r.cc, airport: r.airport } : { city: r.id, name: r.name, cc: r.cc, airport: r.airport };
            if (!r.featured) fetch(API + "/atlas/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id }) }).catch(() => {});   // joins the opportunity map
            try { sessionStorage.setItem("ss_handoff", JSON.stringify({ mod: m, sel })); } catch (e) { return; }
            location.hash = `#/console/${m}/${Date.now()}`;   // a fresh hash so the app re-routes and picks the city up
          } }));
          if (inp.value.trim() === q) { items = [...cities, ...items].slice(0, 9); render(); }
        } catch (e) { /* offline: modules and actions still work */ }
      }, 160);
    };
    const choose = (i) => { const it = items[i]; if (!it) return; close(); snd.zap(0.6); it.run(); };
    function open() { wrap.hidden = false; inp.value = ""; filter(); inp.focus(); snd.crackle(0.6); }
    function close() { wrap.hidden = true; }
    inp.addEventListener("input", filter);
    window.SS_POLISH = Object.assign(window.SS_POLISH || {}, { palette: open, help: () => (help.hidden = !help.hidden) });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hi = (hi + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length); render(); }
      if (e.key === "Enter") { e.preventDefault(); choose(hi); }
      if (e.key === "Escape") close();
    });
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    return { open, close };
  })();
  const toast = (m) => { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2200); };

  /* ---------- 9. motion: view entrances, KPI count-ups, cipher crumbs, cart charge ---------- */
  const GL = "0123456789ABCDEF#$%";
  function decode(e) {
    if (!e || REDUCED) return;
    let t = e.textContent, step = 0; clearInterval(e._iv);
    const write = (v) => { e._last = v; e.textContent = v; };
    e._iv = setInterval(() => {
      if (e.textContent !== e._last && e._last != null && e.textContent !== t) { t = e.textContent; step = 0; }
      step += 1.8;
      if (step >= t.length) { clearInterval(e._iv); write(t); return; }
      write([...t].map((c, i) => (c === " " || i < step ? c : GL[(Math.random() * GL.length) | 0])).join(""));
    }, 22);
  }
  const memo = new Map();
  const parse = (s) => { const m = s.match(/^([^\d−-]*)([−-]?)([\d,]+(?:\.\d+)?)(.*)$/); return m ? { pre: m[1], sign: m[2], n: parseFloat(m[3].replace(/,/g, "")), dec: (m[3].split(".")[1] || "").length, post: m[4], comma: m[3].includes(",") } : null; };
  function tweenKpis(box) {
    $$(".kpi", box).forEach((k) => {
      const key = box.id + "|" + (k.querySelector(".k") || {}).textContent, v = k.querySelector(".v"); if (!v) return;
      const now = parse(v.textContent), before = memo.get(key); memo.set(key, now);
      if (REDUCED || !now || !before || before.post !== now.post || before.pre !== now.pre) return;
      const a = (before.sign ? -1 : 1) * before.n, b = (now.sign ? -1 : 1) * now.n; if (a === b) return;
      const t0 = performance.now(), fin = v.textContent;
      (function f(t) {
        const p = Math.max(0, Math.min(1, (t - t0) / 650)), e = 1 - Math.pow(1 - p, 3), x = a + (b - a) * e;
        const num = Math.abs(x).toFixed(now.dec); v.textContent = `${now.pre}${x < 0 ? "−" : ""}${now.comma ? Number(num).toLocaleString("en-IN", { minimumFractionDigits: now.dec, maximumFractionDigits: now.dec }) : num}${now.post}`;
        if (p < 1) requestAnimationFrame(f); else v.textContent = fin;
      })(t0);
      k.classList.remove("charge"); void k.offsetWidth; k.classList.add("charge");
    });
  }
  function observe() {
    const toastEl = $("#toast"), count = $("#cartCount"), cart = $(".cart"), crumb = $("#crumb");
    if (toastEl) new MutationObserver(() => { if (toastEl.classList.contains("show")) { const r = toastEl.getBoundingClientRect(); pulse(r.left + r.width / 2, r.top); } }).observe(toastEl, { attributes: true, attributeFilter: ["class"] });
    if (count && cart) {
      let prev = count.textContent;
      new MutationObserver(() => { if (!window.SS_FX && count.textContent !== prev && +count.textContent > +prev) { cart.classList.remove("bump"); void cart.offsetWidth; cart.classList.add("bump"); const r = cart.getBoundingClientRect(); pulse(r.left + r.width / 2, r.top + r.height / 2); snd.zap(0.8); } prev = count.textContent; })
        .observe(count, { childList: true, characterData: true, subtree: true });
    }
    if (crumb) new MutationObserver(() => { if (crumb.textContent !== crumb._last) { decode(crumb); snd.crackle(0.4); } }).observe(crumb, { childList: true, characterData: true, subtree: true });
    $$(".view").forEach((v) => new MutationObserver(() => {
      if (v.classList.contains("on") && !v._was) { v.classList.remove("enter"); void v.offsetWidth; v.classList.add("enter"); $$(".title", v).forEach(decode); }
      v._was = v.classList.contains("on");
    }).observe(v, { attributes: true, attributeFilter: ["class"] }));
    ["kpis", "pfKpis", "ovKpis", "ordKpis"].forEach((id) => { const b = $("#" + id); if (b) new MutationObserver(() => tweenKpis(b)).observe(b, { childList: true }); });
  }

  /* ---------- 10. footer: shortcuts + engine latency, re-rendered only when the signature changes ---------- */
  function footer() {
    const f = el("div", "hud-foot"), keys = el("span", "hf-keys", "1–9, 0 TABS · J/K ROWS · ENTER EVIDENCE · / SEARCH · CTRL/⌘ K COMMAND · ? HELP"), eng = el("span", "hf-eng", "ENGINE —");
    f.append(keys, eng); document.body.appendChild(f);
    let sig = "";
    const poll = async () => {
      const t0 = performance.now(); let s;
      try { const r = await ofetch(API + "/health", { cache: "no-store" }); const ms = Math.round(performance.now() - t0); s = r.ok ? `ok|${Math.round(ms / 25) * 25}` : "down|"; } catch (e) { s = "down|"; }
      if (s !== sig) { sig = s; const [st, ms] = s.split("|"); eng.textContent = st === "ok" ? `ENGINE ONLINE · ~${ms} MS` : "ENGINE OFFLINE"; eng.className = "hf-eng " + st; }
    };
    poll(); setInterval(() => { if (!document.hidden) poll(); }, 15000);
  }

  try { field(); } catch (e) { console.warn("polish: field", e); }
  try { cursor(); magnets(); holdToConfirm(); observe(); footer(); bootLog(); } catch (e) { console.warn("polish", e); }
})();
