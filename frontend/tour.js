/* STOCKSHOCK first-run tour. Shown ONCE, only for an account created a moment ago (sign-in sets ss_tour_pending),
   right as the command centre opens. Returning users go straight in. Volt narrates; Next / Skip / Esc; a spotlight
   walks the rail; multilingual through I18N; replayable from Volt's "Tour" button. Additive: touches no app state. */
(function () {
  const t = (k, v) => (window.I18N ? I18N.t(k, v) : k);
  const $ = (s) => document.querySelector(s);
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const STEPS = [
    { h: "tour.1h", p: "tour.1p", art: "⚡", target: null },
    { h: "tour.sideH", p: "tour.side", art: "☰ 📍", target: "#side|#sideBtn" },
    { h: "tour.2h", p: "tour.2p", art: "🏨 ✈ 🎟", target: '.rail nav a[data-mod="hotels"]', mod: "hotels" },
    { h: "tour.3h", p: "tour.3p", art: "⚗ 📈", target: '.rail nav a[data-mod="lab"]' },
    { h: "tour.4h", p: "tour.4p", art: "⛓ 🛰", target: '.rail nav a[data-mod="ledger"]' },
    { h: "tour.palH", p: "tour.pal", art: "⌘K", target: "#palBtn" },
    { h: "tour.5h", p: "tour.5p", art: "🤖", target: "#voltDock|.volt-bot" },
    { h: "tour.guideH", p: "tour.guide", art: "📖 ▶", target: "#guideBtn" },
  ];
  // v16: a step may name several targets ("a|b"); the first one that is on screen gets the spotlight
  const pick = (sel) => sel && sel.split("|").map((x) => document.querySelector(x)).find((e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth; });
  let i = 0, root = null, spot = null, lastFocus = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function place() {
    const s = STEPS[i]; if (!spot) return;
    const target = pick(s.target);
    if (!target) { spot.style.opacity = "0"; return; }
    const r = target.getBoundingClientRect(), pad = 6;
    Object.assign(spot.style, { opacity: "1", left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px", borderRadius: target.classList.contains("volt-bot") ? "50%" : "4px" });
  }
  function render() {
    const s = STEPS[i]; root.textContent = "";
    const card = el("section", "tour-card"); card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-labelledby", "tourH");
    card.append(el("p", "tour-k", t("tour.k", { n: i + 1, t: STEPS.length })));
    const h = el("h2", "tour-h", t(s.h)); h.id = "tourH"; card.append(h, el("p", "tour-p", t(s.p)));
    const art = el("div", "tour-art"); art.append(el("span", null, s.art)); card.append(art);
    const foot = el("div", "tour-foot"), dots = el("div", "tour-dots"); STEPS.forEach((_, k) => dots.append(el("i", k === i ? "on" : "")));
    const btns = el("div", "tour-btns"), skip = el("button", null, t("tour.skip")), next = el("button", "go", t(i === STEPS.length - 1 ? "tour.done" : "tour.next"));
    skip.type = next.type = "button"; skip.addEventListener("click", finish); next.addEventListener("click", () => (i < STEPS.length - 1 ? go(i + 1) : finish()));
    btns.append(skip, next); foot.append(dots, btns); card.append(foot); root.append(card);
    // keep the card away from the spotlit target
    const tg = s.target || "";
    card.style.marginLeft = /#side|\.rail/.test(tg) ? "22vw" : ""; card.style.marginRight = /#voltDock/.test(tg) ? "30vw" : "";
    card.style.marginTop = /#palBtn|#guideBtn/.test(tg) ? "22vh" : ""; card.style.marginBottom = "";
    setTimeout(() => next.focus({ preventScroll: true }), 30); place();
    if (window.SS_SND) SS_SND.chime(0.6);
  }
  function go(k) { i = k; if (STEPS[i].mod && !REDUCED) { /* show the real module behind the dimmer */ location.hash = "#/console/" + STEPS[i].mod; } render(); }
  function key(e) {
    if (!root) return;
    if (e.key === "Escape") { e.preventDefault(); finish(); }
    else if (e.key === "ArrowRight" || e.key === "Enter") { if (document.activeElement && document.activeElement.tagName === "BUTTON" && e.key === "Enter") return; e.preventDefault(); i < STEPS.length - 1 ? go(i + 1) : finish(); }
    else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); go(i - 1); }
  }
  function seenKey() { try { const u = JSON.parse(localStorage.getItem("ss_user") || "null"); return "ss_tour_seen:" + ((u && u.email) || "guest"); } catch (e) { return "ss_tour_seen:guest"; } }
  function start(force) {
    if (root) return;
    lastFocus = document.activeElement; i = 0;
    root = el("div", "tour"); spot = el("div", "tour-spot"); document.body.append(spot, root);
    addEventListener("keydown", key, true); addEventListener("resize", place); addEventListener("scroll", place, { passive: true }); if (scrollY > 0) scrollTo({ top: 0 });   // v18: the page scrolls, so the spotlight follows it
    render();
    if (!force && window.VOLT) VOLT.close();
  }
  function finish() {
    try { localStorage.setItem(seenKey(), "1"); localStorage.removeItem("ss_tour_pending"); } catch (e) {}
    if (root) { root.remove(); spot.remove(); root = spot = null; }
    removeEventListener("keydown", key, true); removeEventListener("resize", place); removeEventListener("scroll", place);
    location.hash = "#/console/overview";
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    if (window.VOLT) setTimeout(() => VOLT.open(), 400);
  }
  addEventListener("ss:lang", () => { if (root) render(); });
  window.SS_TOUR = { start, finish };
  // only a brand-new account (flag set by the sign-up), and only once per account
  let pending = null; try { pending = localStorage.getItem("ss_tour_pending"); } catch (e) {}
  if (pending && !localStorage.getItem(seenKey())) {
    const wait = () => (document.querySelector(".syslog") ? setTimeout(wait, 250) : setTimeout(() => start(false), 300));
    setTimeout(wait, 600);
  }
})();
