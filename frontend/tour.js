/* STOCKSHOCK judge tour (v22). Each step opens the real module, scrolls to the part being explained and lights it up:
   everything else dims, a pulsing frame sits on the feature, and the card sits beside it with what it does and one thing
   to try. Shown once for a new account (sign-up / judge demo set ss_tour_pending), replayable from ▶, the guide or Volt.
   ← → Enter Esc work; multilingual through I18N; touches no app state except the module shown. */
(function () {
  const t = (k, v) => (window.I18N ? I18N.t(k, v) : k);
  const $ = (s) => document.querySelector(s);
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // mod: module to open · sel: what to light up · up: grow to the nearest card around it
  const STEPS = [
    { id: 1 },
    { id: 2, mod: "overview", sel: "#ovMap" },
    { id: 3, mod: "hotels", sel: "#riskSeg", up: ".card" },
    { id: 4, mod: "hotels", sel: "#kpis" },
    { id: 5, mod: "hotels", sel: "#demandChart", up: ".card" },
    { id: 6, mod: "hotels", sel: "#planList", up: ".card" },
    { id: 8, mod: "flights", sel: '.rail nav a[data-mod="flights"]|nav a[data-mod="flights"]', extra: '.rail nav a[data-mod="experiences"]|nav a[data-mod="experiences"]' },
    { id: 9, mod: "radar", sel: "#rdBody", up: ".card" },
    { id: 10, mod: "portfolio", sel: "#pfKpis" },
    { id: 11, mod: "orders", sel: "#ordBody", up: ".card" },
    { id: 7, mod: "lab", sel: "#labHist", up: ".card" },
    { id: 12, mod: "lab", sel: "#labShock", up: ".card" },
    { id: 13, mod: "lab", sel: "#btSeason", up: ".card" },
    { id: 14, mod: "ledger", sel: "#ldChain", up: ".card" },
    { id: 15, mod: "live", sel: "#lvSearch", up: ".card" },
    { id: 16, sel: "#voltDock|.volt-bot" },
    { id: 17, sel: "#keysBtn|#palBtn", extra: "#guideBtn", end: "overview" },
  ];
  const N = STEPS.length;
  const visible = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 12 && r.height > 8 && r.right > 0 && r.left < innerWidth; };
  const pick = (sel) => sel && sel.split("|").map((x) => document.querySelector(x)).find(visible);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let i = 0, root = null, spot = null, spot2 = null, card = null, lastFocus = null, target = null, extraEl = null, token = 0;

  const modName = (m) => { const a = document.querySelector(`nav a[data-mod="${m}"] em`); return a ? a.textContent.trim() : ""; };
  function frame(box, e) {
    if (!e) { box.style.opacity = "0"; return null; }
    const r = e.getBoundingClientRect(), pad = 8, vh = innerHeight, vw = innerWidth;
    const top = Math.max(6, r.top - pad), bot = Math.min(vh - 6, r.bottom + pad), left = Math.max(6, r.left - pad), right = Math.min(vw - 6, r.right + pad);
    Object.assign(box.style, { opacity: "1", left: left + "px", top: top + "px", width: Math.max(0, right - left) + "px", height: Math.max(0, bot - top) + "px",
      borderRadius: e.classList.contains("volt-bot") ? "50%" : "10px" });
    return { left, top, right, bottom: bot };
  }
  // the card goes beside the lit area: right, else left, else below, else above; a phone docks it at the bottom
  function placeCard(b) {
    if (!card) return;
    const vw = innerWidth, vh = innerHeight, g = 18;
    card.classList.toggle("tour-dock", vw < 760);
    card.classList.toggle("tour-dock-top", vw < 760 && !!b && (b.top + b.bottom) / 2 > vh * 0.6);
    if (vw < 760) { card.style.left = card.style.top = card.style.width = ""; return; }
    const R = b ? vw - b.right - g * 2 : 0, L = b ? b.left - g * 2 : 0;
    // beside the lit area when a side has room (narrowing the card to fit a side column), else below/above, else a corner
    const side = !b ? null : R >= 400 ? "r" : L >= 400 ? "l" : R >= 290 ? "r" : L >= 290 ? "l" : null;
    card.style.width = side ? Math.min(400, side === "r" ? R : L) + "px" : "";
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let x, y;
    if (!b) { x = (vw - cw) / 2; y = (vh - ch) / 2; }
    else if (side === "r") { x = b.right + g; y = b.top; }
    else if (side === "l") { x = b.left - cw - g; y = b.top; }
    else if (vh - b.bottom > ch + g) { x = b.left; y = b.bottom + g; }
    else if (b.top > ch + g) { x = b.left; y = b.top - ch - g; }
    else { x = vw - cw - g; y = vh - ch - g; }
    card.style.left = Math.round(Math.min(Math.max(g, x), vw - cw - g)) + "px";
    card.style.top = Math.round(Math.min(Math.max(g, y), vh - ch - g)) + "px";
  }
  function place() { if (!root) return; const b = frame(spot, target); frame(spot2, extraEl); placeCard(b); }

  function render() {
    const s = STEPS[i], k = "jt." + s.id;
    card.textContent = "";
    const where = s.mod ? modName(s.mod) : "";
    card.append(el("p", "tour-k", t("jt.k", { n: i + 1, t: N }) + (where ? " · " + where : "")));
    const h = el("h2", "tour-h", t(k + "h")); h.id = "tourH";
    card.append(h, el("p", "tour-p", t(k + "p")));
    const tr = el("p", "tour-try"); tr.append(el("b", null, t("jt.try")), document.createTextNode(" " + t(k + "d"))); card.append(tr);
    const bar = el("div", "tour-bar"); const fill = el("i"); fill.style.width = ((i + 1) / N) * 100 + "%"; bar.append(fill); card.append(bar);
    const foot = el("div", "tour-foot"), btns = el("div", "tour-btns");
    const skip = el("button", "ghost", t("tour.skip")), back = el("button", null, "← " + t("jt.back")), next = el("button", "go", i === N - 1 ? t("tour.done") : t("tour.next") + " →");
    [skip, back, next].forEach((b) => (b.type = "button"));
    back.disabled = i === 0;
    skip.addEventListener("click", finish); back.addEventListener("click", () => i > 0 && go(i - 1)); next.addEventListener("click", () => (i < N - 1 ? go(i + 1) : finish()));
    foot.append(skip); btns.append(back, next); foot.append(btns); card.append(foot);
    setTimeout(() => next.focus({ preventScroll: true }), 30);
  }

  // open the module, wait for the feature to be drawn, scroll it into view, then light it up
  async function go(k) {
    i = k; const s = STEPS[i], my = ++token;
    target = extraEl = null; spot.style.opacity = spot2.style.opacity = "0";
    render(); placeCard(null);
    if (s.mod && !location.hash.endsWith("/" + s.mod)) location.hash = "#/console/" + s.mod;
    const t0 = performance.now();
    while (performance.now() - t0 < 6000) {
      let e = pick(s.sel); if (e && s.up) e = e.closest(s.up) || e;
      if (e && (e.children.length || e.tagName === "svg" || e.textContent.trim() || /A|BUTTON/.test(e.tagName))) { target = e; break; }
      await new Promise((r) => setTimeout(r, 120)); if (my !== token) return;
    }
    if (my !== token || !root) return;
    if (target) {
      const r = target.getBoundingClientRect();
      const phone = innerWidth < 760;
      if (phone || r.top < 70 || r.bottom > innerHeight - 30) target.scrollIntoView({ block: phone || r.height > innerHeight * 0.7 ? "start" : "center", behavior: REDUCED ? "auto" : "smooth" });
      extraEl = s.extra ? pick(s.extra) : null;
      await new Promise((r) => setTimeout(r, REDUCED ? 60 : 480)); if (my !== token) return;
    }
    root.classList.toggle("dim", !target); place(); card.classList.remove("in"); void card.offsetWidth; card.classList.add("in");
    if (window.SS_SND) SS_SND.chime(0.5);
  }

  function key(e) {
    if (!root) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(); }
    else if (e.key === "ArrowRight" || (e.key === "Enter" && !(document.activeElement && document.activeElement.tagName === "BUTTON"))) { e.preventDefault(); e.stopPropagation(); i < N - 1 ? go(i + 1) : finish(); }
    else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); e.stopPropagation(); go(i - 1); }
  }
  function seenKey() { try { const u = JSON.parse(localStorage.getItem("ss_user") || "null"); return "ss_tour_seen:" + ((u && u.email) || "guest"); } catch (e) { return "ss_tour_seen:guest"; } }
  let raf = 0; const onMove = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };
  function start() {
    if (root) return;
    lastFocus = document.activeElement;
    root = el("div", "tour"); spot = el("div", "tour-spot"); spot2 = el("div", "tour-spot two");
    card = el("section", "tour-card"); card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "false"); card.setAttribute("aria-labelledby", "tourH");
    root.append(card); document.body.append(spot, spot2, root); document.body.classList.add("touring");
    addEventListener("keydown", key, true); addEventListener("resize", onMove); addEventListener("scroll", onMove, { passive: true, capture: true });
    if (window.VOLT && innerWidth < 1180) VOLT.close();
    go(0);
  }
  function finish() {
    try { localStorage.setItem(seenKey(), "1"); localStorage.removeItem("ss_tour_pending"); } catch (e) {}
    token++;
    if (root) { root.remove(); spot.remove(); spot2.remove(); root = spot = spot2 = card = null; }
    document.body.classList.remove("touring");
    removeEventListener("keydown", key, true); removeEventListener("resize", onMove); removeEventListener("scroll", onMove, { capture: true });
    location.hash = "#/console/overview"; scrollTo({ top: 0 });
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  addEventListener("ss:lang", () => { if (root) { render(); place(); } });
  window.SS_TOUR = { start, finish };
  // only a brand-new account (flag set by the sign-up or the judge demo), and only once per account
  let pending = null; try { pending = localStorage.getItem("ss_tour_pending"); } catch (e) {}
  if (pending && !localStorage.getItem(seenKey())) {
    const wait = () => (document.querySelector(".syslog") ? setTimeout(wait, 250) : setTimeout(start, 300));
    setTimeout(wait, 600);
  }
})();
