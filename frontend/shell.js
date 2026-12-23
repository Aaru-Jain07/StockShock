/* STOCKSHOCK v16 · the BriefReady console shell.
   Wires the bar (⌘K, bell, user guide, tour, shortcuts, sound, ☰), the left list of today's places with a Board view,
   and the activity log beside Volt. It only reads the engine (GET /api/atlas, /api/radar) and hands a pick to the
   module that plans it the same way the landing demo does (sessionStorage ss_handoff); app.js state is untouched.
   All dynamic text goes in through textContent. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const t = (k, en) => { if (!window.I18N) return en || k; const v = I18N.t(k); return v === k && en ? en : v; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const shell = $(".console.shell2"); if (!shell) return;

  // ---------- activity log (right column, under Volt) ----------
  const log = $("#actLog");
  function act(text) {
    if (!log) return;
    const li = el("li"), tm = el("time", null, new Date().toTimeString().slice(0, 5)); li.append(tm, el("span", null, text));
    log.prepend(li); while (log.children.length > 40) log.lastChild.remove();
  }
  addEventListener("ss:module", (e) => { const m = e.detail && e.detail.mod; if (m) act(t("cc.crumb", "Command centre") + " · " + t("mod." + m, m) + (e.detail.sel && e.detail.sel.name ? " · " + e.detail.sel.name : "")); });
  addEventListener("ss:volt", (e) => { const m = e.detail || {}; if (m.who === "you") act("Volt ← " + String(m.text || "").slice(0, 70)); });
  addEventListener("ss:lang", () => act("文A " + (window.I18N ? I18N.lang : "")));

  // ---------- bar buttons ----------
  const on = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener("click", fn); return b; };
  on("palBtn", () => window.SS_POLISH ? SS_POLISH.palette() : dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true })));
  on("keysBtn", () => window.SS_POLISH && SS_POLISH.help());
  on("tourBtn", () => window.SS_TOUR ? SS_TOUR.start(true) : (location.href = "signin.html"));
  const snd = on("sndBtn", () => {
    const now = snd.getAttribute("aria-pressed") !== "true";
    snd.setAttribute("aria-pressed", String(now)); try { localStorage.setItem("ss_sound", now ? "1" : "0"); } catch (e) {}
    act(now ? "♪ Sound on" : "♪ Sound off");
  });
  try { if (snd) snd.setAttribute("aria-pressed", String(localStorage.getItem("ss_sound") !== "0")); } catch (e) {}
  const side = $("#side"), sideBtn = on("sideBtn", () => { const o = side.classList.toggle("open"); sideBtn.setAttribute("aria-expanded", String(o)); });
  const keysBar = $("#keysBar");
  const wide = matchMedia("(min-width: 821px)");
  const keysFit = () => { if (keysBar) { keysBar.hidden = !wide.matches; document.body.classList.toggle("show-keys", wide.matches); } };
  keysFit(); wide.addEventListener && wide.addEventListener("change", keysFit);

  // ---------- user guide (modal; the full page is guide.html) ----------
  // v22: the in-console guide is written for a judge opening the link alone: a 5-minute path, then every module with one thing to try
  const PATH = [
    ["▶", "Take the guided tour", "17 short steps; each opens the real screen and lights up the feature it explains (about 3 minutes)."],
    ["5", "Plan a pre-buy", "Hotels: pick a city and a risk appetite, read profit vs today's rule, then press and hold Book on one week."],
    ["7", "Confirm it", "Orders: confirm the line you booked. It is held, then committed in the ledger."],
    ["9", "Verify the money trail", "Ledger: press Verify chain. Every entry is double-entry, in whole paise, SHA-256 chained."],
    ["8", "Check the proof", "Stress lab: shock demand −30%, then read the 2025–26 season replay against today's rule."],
    ["🤖", "Ask Volt", "\u201cWhich city should I pre-buy this week?\u201d by text or voice, in any of 17 languages."],
  ];
  const MODULES = [
    ["1", "Overview", "Live opportunity map of 118 cities, today's top picks and brief.", "Click a dot on the map."],
    ["2", "Radar", "Every place, product and week ranked, with the reasons.", "J/K to move, Enter for evidence."],
    ["3", "Portfolio", "One budget split across up to 8 cities and every product.", "Add a city, change the budget."],
    ["4", "Flights", "Airline seat blocks on a route.", "Pick from and to airports."],
    ["5", "Hotels", "Room blocks for any of 1,71,567 cities: forecast band, buy list, risk.", "Switch Balanced to Bold."],
    ["6", "Experiences", "Passes for tours and attractions.", "Search any city."],
    ["7", "Orders", "Every pre-buy in one book: hold, confirm, cancel.", "Confirm all pending."],
    ["8", "Stress lab", "Shock demand or price; 60 futures; season back-test.", "Drag Demand shock."],
    ["9", "Ledger", "Double-entry, hash-chained record of every rupee; CSV export.", "Verify chain."],
    ["0", "Live & alerts", "Real 7-day weather and FX; alerts to your own verified contact.", "Send test alert."],
  ];
  const gm = $("#guideModal");
  function guide() {
    if (!gm) { location.href = "guide.html"; return; }
    gm.textContent = "";
    const box = el("div", "gm"); box.setAttribute("role", "document");
    const x = el("button", "kbtn gm-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
    const h = el("h3", null, t("hero.guide", "User guide")); h.id = "guideH";
    box.append(x, h, el("p", "muted small", "STOCKSHOCK · VoyageHack 4.0 · TBO inventory optimisation"));
    box.append(el("p", "gm-lead", "STOCKSHOCK tells a travel company how much hotel, flight and experience stock to pre-buy each week, tests each plan on 60 possible futures, and books it with a money trail anyone can verify. A plan that earns less than today's rule, or serves fewer travellers, is never shipped."));
    const tourBig = el("button", "gm-tour", "▶ " + t("sh.tour", "Guided tour")); tourBig.type = "button";
    tourBig.addEventListener("click", () => { close(); if (window.SS_TOUR) SS_TOUR.start(true); });
    box.append(tourBig);
    box.append(el("h4", null, "Judge's 5-minute path"));
    const ol = el("ol", "gm-path");
    PATH.forEach(([k, a, b]) => { const li = el("li"); li.append(el("kbd", null, k), el("strong", null, a), el("span", null, b)); ol.append(li); });
    box.append(ol);
    box.append(el("h4", null, "Every module (press its key)"));
    const tb = el("div", "gm-mods");
    MODULES.forEach(([k, n, d, tr]) => { const r = el("button", "gm-mod"); r.type = "button"; r.append(el("kbd", null, k), el("strong", null, n), el("span", null, d), el("em", null, "Try: " + tr));
      r.addEventListener("click", () => { close(); location.hash = "#/console/" + ["overview", "radar", "portfolio", "flights", "hotels", "experiences", "orders", "lab", "ledger", "live"][(+k + 9) % 10]; }); tb.append(r); });
    box.append(tb);
    box.append(el("h4", null, "Around the modules"));
    box.append(el("p", null, "Left: today's places, best first (▦ Board shows them as cards) and your saved plans. Right: Volt, the robot co-pilot, with the activity log under it. Top: Ctrl/⌘ K command menu, language, sound, alerts 🔔, this guide 📖, the tour ▶, shortcuts ⌨ and the order basket."));
    box.append(el("h4", null, "Keyboard"));
    box.append(el("p", null, "1–9 and 0 open the modules · Ctrl/⌘ K command menu · / search a city · J / K move through rows · Enter opens a row's evidence · ? every shortcut · Esc closes."));
    box.append(el("h4", null, "What is real"));
    box.append(el("p", null, "Real: 1,71,567 cities, airports and distances, today's exchange rates and weather, the forecasting, optimisation and ledger maths, and the SMS / WhatsApp / email alerts. Simulated: the booking history, because TBO's is not public; every screen that uses it says so."));
    const row = el("p", "gm-links"); const full = el("a", "link", "Full guide page →"); full.href = "guide.html";
    const st = el("a", "link", "System status (7 live checks) →"); st.href = "status.html";
    row.append(full, st); box.append(row);
    gm.append(box); gm.hidden = false; tourBig.focus(); act("📖 " + t("hero.guide", "User guide"));
    function close() { gm.hidden = true; const g = $("#guideBtn"); if (g) g.focus(); }
    gm.onclick = (e) => { if (e.target === gm) close(); };
    gm.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  }
  on("guideBtn", guide);
  window.SS_SHELL = { guide, act };

  // ---------- data: today's places + alerts, painted from disk first ----------
  const DAY = new Date().toDateString();
  async function get(path, ttl = 6e5) {
    const k = "ssc:" + path;
    try { const c = JSON.parse(localStorage.getItem(k) || "null"); if (c && c.d === DAY && Date.now() - c.t < ttl) { refresh(); return { v: c.v, ms: 0 }; } } catch (e) {}
    return refresh(true);
    async function refresh(wait) {
      const t0 = performance.now();
      const p = fetch(API + path).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((v) => {
        try { const s = JSON.stringify({ t: Date.now(), d: DAY, v }); if (s.length < 400000) localStorage.setItem(k, s); } catch (e) {}
        return { v, ms: Math.round(performance.now() - t0) };
      });
      if (!wait) { p.catch(() => {}); return null; }
      return p;
    }
  }
  const modFor = (kind) => (kind === "hotel" ? "hotels" : kind === "flight" ? "flights" : "experiences");
  const selFor = (p) => (/^w\d+$/.test(p.id) ? { city: p.id, name: p.name, cc: p.cc, airport: p.airport } : { dest: p.id, name: p.name, cc: p.cc, airport: p.airport });
  function plan(p, kind) {
    const mod = modFor(kind || (p.top && p.top.kind));
    try { sessionStorage.setItem("ss_handoff", JSON.stringify({ mod, sel: selFor(p) })); } catch (e) {}
    act("＋ " + p.name + " → " + t("mod." + mod, mod));
    side.classList.remove("open"); if (sideBtn) sideBtn.setAttribute("aria-expanded", "false");
    board(false);
    const h = "#/console/" + mod;
    if (location.hash === h) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h;
  }

  const list = $("#sideList"), q = $("#sideQ"), ins = $("#sideIns");
  let picks = [];
  for (let i = 0; i < 8 && list; i++) list.appendChild(el("li", "skel"));
  function row(p) {
    const li = el("li"), b = el("button"); b.type = "button"; b.setAttribute("role", "option");
    const s = (p.top && p.top.score) || 0, fc = p.top && p.top.fare_change_pct;
    b.append(el("span", null, p.name), el("small", null, [p.country, p.top && p.top.product].filter(Boolean).join(" · ")));
    const sc = el("b", fc == null ? "" : fc < 0 ? "up" : "dn", String(s)); sc.title = "Today's score (0–100)" + (fc == null ? "" : `; price ${fc > 0 ? "+" : ""}${fc}% today`);
    b.appendChild(sc); b.addEventListener("click", () => plan(p)); li.appendChild(b); return li;
  }
  function paint() {
    if (!list) return;
    const f = (q && q.value.trim().toLowerCase()) || "";
    const show = picks.filter((p) => !f || (p.name + " " + p.country + " " + (p.continent_name || "")).toLowerCase().includes(f));
    list.textContent = ""; show.slice(0, 80).forEach((p) => list.appendChild(row(p)));
    if (!show.length) list.appendChild(el("li", "muted small", "—"));
  }
  if (q) q.addEventListener("input", paint);
  if (q) q.addEventListener("keydown", (e) => { if (e.key === "Enter") { const b = $("#sideList button"); if (b) b.click(); } });

  get("/atlas").then((r) => {
    if (!r) return;
    const a = r.v; picks = (a.picks || []).slice().sort((x, y) => ((y.top && y.top.score) || 0) - ((x.top && x.top.score) || 0));
    const d = $("#sideDate"); if (d) d.textContent = a.date || "";
    paint();
    if (ins) {
      ins.textContent = "";
      const best = picks[0], mv = (a.movers || [])[0];
      ins.appendChild(el("p", "side-k", t("sh.ins", "Insights")));
      const l1 = el("div"); l1.append(el("b", null, String(picks.length)), document.createTextNode(` places on ${Object.keys(a.counts || {}).length} continents, re-scored today`)); ins.appendChild(l1);
      if (best) { const l2 = el("div"); l2.append(document.createTextNode("Best now: "), el("b", null, best.name), document.createTextNode(" · " + (best.top ? best.top.product : ""))); ins.appendChild(l2); }
      if (mv) { const l3 = el("div"); l3.append(document.createTextNode("Cheaper today: "), el("b", null, mv.name), document.createTextNode(` ${mv.fare_change_pct}%`)); ins.appendChild(l3); }
    }
    act(`${t("sh.places", "Today's places")} · ${picks.length} · ${r.ms ? t("sh.loaded", "loaded in") + " " + r.ms + " ms" : "from cache"}`);
    if (boardOn) drawBoard();
  }).catch(() => { if (list) { list.textContent = ""; list.appendChild(el("li", "muted small", "Engine offline. The modules still work from their own fallbacks.")); } });

  // ---------- bell: today's hot alerts from the radar ----------
  const bellBtn = $("#bellBtn"), bellN = $("#bellN"), pop = $("#bellPop");
  let alerts = [];
  get("/radar").then((r) => {
    if (!r) return;
    alerts = (r.v.alerts || []).filter((x) => x.level === "hot").slice(0, 8);
    if (bellN) { bellN.textContent = String(alerts.length); bellN.hidden = !alerts.length; }
  }).catch(() => {});
  function bell(open) {
    if (!pop) return;
    const o = open == null ? pop.hidden : open; pop.hidden = !o; bellBtn.setAttribute("aria-expanded", String(o));
    if (!o) return;
    pop.textContent = ""; pop.appendChild(el("h5", null, "🔔 " + t("sh.bell", "Alerts")));
    if (!alerts.length) { pop.appendChild(el("p", "muted small", t("sh.bellNone", "Nothing needs you right now."))); return; }
    const ul = el("ul");
    alerts.forEach((a) => {
      const li = el("li"), b = el("button", null, a.text); b.type = "button";
      b.addEventListener("click", () => { bell(false); const p = picks.find((x) => x.id === a.dest_id) || { id: a.dest_id, name: a.text.split(" in ")[1] ? a.text.split(" in ")[1].split(" —")[0] : a.dest_id }; plan(p, a.kind); });
      li.appendChild(b); ul.appendChild(li);
    });
    pop.appendChild(ul); pop.appendChild(el("p", "muted small", "Demand figures are simulated; prices and FX are today's."));
    if (bellN) bellN.hidden = true;
  }
  if (bellBtn) bellBtn.addEventListener("click", (e) => { e.stopPropagation(); bell(); });
  document.addEventListener("click", (e) => { if (pop && !pop.hidden && !pop.contains(e.target)) bell(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pop && !pop.hidden) bell(false); });

  // ---------- Board: every place as a card grid, inside the work area ----------
  const stage = $("#stage"), boardBtn = $("#boardBtn");
  let boardOn = false, boardView = null;
  function drawBoard() {
    if (!boardView) return;
    boardView.textContent = "";
    boardView.appendChild(el("p", "eyebrow", t("sh.boardH", "Board: every place by today's score")));
    const g = el("div", "board-grid");
    picks.forEach((p) => {
      const b = el("button"); b.type = "button";
      b.append(el("small", null, (p.continent_name || "") + " · " + (p.country || "")), el("strong", null, p.name), el("b", null, String((p.top && p.top.score) || 0)), el("small", null, p.top ? p.top.product : ""));
      b.addEventListener("click", () => plan(p)); g.appendChild(b);
    });
    boardView.appendChild(g);
    boardView.appendChild(el("p", "muted small", t("sh.note", "Booking history is simulated (TBO's is not public); cities, airports, distances and today's FX are real.")));
  }
  function board(open) {
    boardOn = open == null ? !boardOn : open;
    if (boardBtn) boardBtn.setAttribute("aria-pressed", String(boardOn));
    if (!boardOn) { if (boardView && boardView.classList.contains("on")) dispatchEvent(new HashChangeEvent("hashchange")); return; }
    if (!boardView) { boardView = el("section", "view"); boardView.dataset.view = "board"; stage.appendChild(boardView); }
    drawBoard();
    $$(".view").forEach((v) => v.classList.toggle("on", v === boardView));
    $$(".rail nav a").forEach((a) => a.classList.remove("on"));
    const c = $("#crumb"); if (c) c.textContent = t("sh.board", "Board");
    stage.scrollTop = 0; scrollTo({ top: 0 }); act("▦ " + t("sh.board", "Board"));
  }
  if (boardBtn) boardBtn.addEventListener("click", () => board());
  addEventListener("ss:module", () => { if (boardOn) { boardOn = false; if (boardBtn) boardBtn.setAttribute("aria-pressed", "false"); } });
  // clicking the tab that is already active while the Board shows brings that module back
  $$(".rail nav a").forEach((a) => a.addEventListener("click", () => { if (boardOn && location.hash === a.getAttribute("href")) setTimeout(() => dispatchEvent(new HashChangeEvent("hashchange")), 0); }));

  // + New plan (v18): a small chooser first: what kind of plan, then the right planner opens with its search focused
  const NP = [
    { mod: "flights", ico: "✈", h: ["np.fl", "Flight seats"], p: ["np.flP", "Pre-buy seat blocks on a route, from an Indian hub to any city."] },
    { mod: "hotels", ico: "🏨", h: ["np.ho", "Hotel rooms"], p: ["np.hoP", "Pre-buy room nights in one city, by guest type."] },
    { mod: "experiences", ico: "🎟", h: ["np.ex", "Experiences and transfers"], p: ["np.exP", "Tours, activities and airport transfers in one city."] },
    { mod: "portfolio", ico: "💼", h: ["np.pf", "Several places, one budget"], p: ["np.pfP", "Split one rupee budget across up to 8 places."] },
    { mod: "radar", ico: "📡", h: ["np.ra", "Find where to buy"], p: ["np.raP", "Scan every place and rank this week's best buys."] },
  ];
  let npBox = null, npBack = null;
  function newPlan(open) {
    if (!npBox) {
      npBox = el("div", "np-modal"); npBox.hidden = true; npBox.setAttribute("role", "dialog"); npBox.setAttribute("aria-modal", "true"); npBox.setAttribute("aria-labelledby", "npH");
      const card = el("div", "np-card");
      const head = el("div", "np-head"); const h = el("h3", null, t("np.h", "Start a new plan")); h.id = "npH";
      const x = el("button", "np-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("cc.close", "Close")); x.addEventListener("click", () => newPlan(false));
      head.append(h, x); card.appendChild(head);
      card.appendChild(el("p", "np-sub", t("np.sub", "What do you want to pre-buy? Pick one and the planner opens ready for a place.")));
      const grid = el("div", "np-grid");
      NP.forEach((o, i) => {
        const b = el("button", "np-opt"); b.type = "button"; b.dataset.mod = o.mod;
        b.append(el("span", "np-ico", o.ico), el("strong", null, t(o.h[0], o.h[1])), el("small", null, t(o.p[0], o.p[1])), el("kbd", null, String(i + 1)));
        b.addEventListener("click", () => pick(o.mod)); grid.appendChild(b);
      });
      card.appendChild(grid);
      npBox.appendChild(card); document.body.appendChild(npBox);
      npBox.addEventListener("click", (e) => { if (e.target === npBox) newPlan(false); });
      npBox.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); newPlan(false); }
        const n = +e.key; if (n >= 1 && n <= NP.length) { e.preventDefault(); e.stopPropagation(); pick(NP[n - 1].mod); }
        if (e.key === "Tab") { const f = [...npBox.querySelectorAll("button")]; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
      });
    }
    const show = open !== false;
    if (show) { npBack = document.activeElement; npBox.hidden = false; requestAnimationFrame(() => npBox.classList.add("in")); const f = npBox.querySelector(".np-opt"); if (f) f.focus(); }
    else { npBox.classList.remove("in"); npBox.hidden = true; if (npBack && npBack.focus) npBack.focus(); }
  }
  function pick(mod) {
    newPlan(false); board(false);
    const focus = { flights: "#pTo", hotels: "#pCity", experiences: "#pCity", portfolio: "#pfAdd", radar: "#rdAdd" }[mod];
    const go = () => { const i = focus && $(focus); if (i && i.offsetParent !== null) { i.focus(); i.select && i.select(); } };
    const h = "#/console/" + mod;
    if (location.hash !== h) { location.hash = h; setTimeout(go, 160); } else go();
    const o = NP.find((x) => x.mod === mod) || NP[0]; act("+ " + t("sh.new", "New plan") + " · " + t(o.h[0], o.h[1]));
  }
  on("newPlan", () => newPlan(true));
  addEventListener("ss:lang", () => { if (npBox && npBox.hidden) { npBox.remove(); npBox = null; } });   // rebuilt in the new language next time
  window.SS_SHELL = Object.assign(window.SS_SHELL || {}, { newPlan });

  // v18: the whole page scrolls now (the work area is no longer a fixed box), so a module change goes back to the top
  addEventListener("ss:module", () => { if (stage && getComputedStyle(stage).overflowY === "auto") stage.scrollTop = 0; else if (scrollY > 0) scrollTo({ top: 0 }); });
  if (window.I18N) I18N.apply(shell);
})();
