/* STOCKSHOCK landing — a scroll-driven film in 7 acts.
   UI layer: vanilla JS, works on its own (boot, reticle, magnets, cipher headings, dock, ticker, live demo, sound).
   3D layer: Three.js vendored locally (./vendor), raw GLSL; wrapped in try/catch so the page stays fully usable without WebGL. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const API = (window.STOCKSHOCK_API || "") + "/api";
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
const LITE = (navigator.hardwareConcurrency || 8) <= 4;
// v17: the scroll-driven 3D film and the lit wire are back by default. They load after the first paint (the hero and the
// photo tour show first), cap themselves at 30 fps on slow machines and pause when the tab is hidden.
// ?lite=1, "reduce motion" or a data-saver connection keep the light gradient page with nothing rendering per frame.
const FILM = !/[?&]lite=1/.test(location.search) && !REDUCED && !(navigator.connection && navigator.connection.saveData);
const idle = (ms) => new Promise((res) => { const go = () => (window.requestIdleCallback ? requestIdleCallback(() => res(), { timeout: ms }) : setTimeout(res, 60)); if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true }); });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tt = (k, f) => { const v = window.I18N ? I18N.t(k) : ""; return v && v !== k ? v : f; };   // translated label, English if a language lacks it
const fmt = (n) => Math.round(n).toLocaleString("en-IN");
function inr(x, signed = false) {
  const s = x < 0 ? "−" : signed ? "+" : "", a = Math.abs(x);
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(1)} L`;
  return `${s}₹${Math.round(a).toLocaleString("en-IN")}`;
}
const pointer = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };
addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.nx = e.clientX / innerWidth * 2 - 1; pointer.ny = -(e.clientY / innerHeight * 2 - 1); }, { passive: true });
const bus = new EventTarget();
const fx = { shock: 0, pulse: 0, sx: 0, sy: 0 };   // decaying event energy, fed to shaders and colours
const bump = (k, x = pointer.x, y = pointer.y) => { fx[k] = 1; if (k === "shock") { fx.sx = x; fx.sy = y; } };

/* ---------------------------------------------------------------- real data the whole page runs on */
const getJSON = (u, ms = 6000) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); return fetch(u, { signal: c.signal }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).finally(() => clearTimeout(t)); };
function retryJSON(u, waits, onRetry) {
  return waits.reduce((p, ms, i) => p.catch(() => (i && onRetry && onRetry(i), new Promise((r) => setTimeout(r, i ? 1500 : 0))).then(() => getJSON(u, ms))), Promise.reject());
}
const T0 = performance.now();
const DATA = {};
const LOAD = {
  land: new Promise((res, rej) => { const im = new Image(); im.onload = () => res((DATA.land = im)); im.onerror = rej; im.src = "data/land.png"; }),
  top: getJSON("data/top.json").then((d) => (DATA.top = d)),
  health: retryJSON(API + "/health", [4000, 20000, 30000, 40000], () => bus.dispatchEvent(new Event("health-retry"))).then(() => (DATA.ping = Math.round(performance.now() - T0))),
  // a sleeping server (Render's free plan) can take ~30-60 s to wake, so the radar keeps trying with longer waits instead of giving up after 9 s
  radar: retryJSON(API + "/radar?limit=25", [9000, 20000, 30000, 40000], () => bus.dispatchEvent(new Event("radar-retry"))).then((d) => (DATA.radar = d)),
  cat: retryJSON(API + "/catalog", [9000, 20000, 30000, 40000]).then((d) => (DATA.cat = d)),
  gl: FILM ? idle(1500).then(() => import("three")).then((m) => (DATA.THREE = m)) : Promise.resolve(null),
};

/* ---------------------------------------------------------------- sound: procedural electricity (no audio files) */
const snd = {
  on: true, ctx: null, out: null, nb: null, hum: null, humG: null,
  init() {
    try { this.on = localStorage.getItem("ss_sound") !== "0"; } catch (e) { this.on = true; }
    this.paint();
    $("#snd").addEventListener("click", () => { this.on = !this.on; try { localStorage.setItem("ss_sound", this.on ? "1" : "0"); } catch (e) {} this.paint(); if (this.on) { this.ac(); this.zap(0.7); } else if (this.humG) this.humG.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); });
    const wake = () => { this.woke = true; if (this.on) this.ac(); };   // audio may only start after a user gesture
    ["pointerdown", "keydown", "touchstart"].forEach((t) => addEventListener(t, wake, { passive: true }));
  },
  paint() { const b = $("#snd"); b.textContent = `${tt("nav.sound", "SOUND")} · ${this.on ? tt("lp.on", "ON") : tt("lp.off", "OFF")}`; b.setAttribute("aria-pressed", this.on); },
  ac() {
    if (!this.woke) return null;   // browsers only allow audio after a click or key press
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      const c = (this.ctx = new C());
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6;
      this.out = c.createGain(); this.out.gain.value = 0.9; this.out.connect(comp).connect(c.destination);
      const n = c.sampleRate, buf = c.createBuffer(1, n, n), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.nb = buf;
      // a low electrical hum whose level follows the travelling spark
      const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(); this.humG = c.createGain();
      o.type = "sawtooth"; o.frequency.value = 100; o2.type = "square"; o2.frequency.value = 50.3; lp.type = "lowpass"; lp.frequency.value = 520; this.humG.gain.value = 0;
      o.connect(lp); o2.connect(lp); lp.connect(this.humG).connect(this.out); o.start(); o2.start();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  },
  ready() { return this.on && this.ctx && this.ctx.state === "running"; },
  burst(t, dur, f, q, gain) {
    const c = this.ctx, src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.nb; src.playbackRate.value = 0.7 + Math.random() * 0.8;
    bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out); src.start(t, Math.random() * 0.8, dur + 0.03);
  },
  crackle(k = 1) {   // a handful of tiny static snaps
    if (!this.ready()) return; const t = this.ctx.currentTime, n = 2 + ((Math.random() * 4 * k) | 0);
    for (let i = 0; i < n; i++) this.burst(t + Math.random() * 0.09, 0.006 + Math.random() * 0.03, 2200 + Math.random() * 6500, 3 + Math.random() * 9, 0.05 * k);
  },
  zap(k = 1) {       // an arc: dense static, a falling buzz and a low thump
    if (!this.ready()) return; const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 14; i++) this.burst(t + Math.random() * 0.2 * Math.random(), 0.01 + Math.random() * 0.05, 1500 + Math.random() * 7000, 2 + Math.random() * 6, 0.09 * k);
    const o = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(2600, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.22);
    bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 1.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(bp).connect(g).connect(this.out); o.start(t); o.stop(t + 0.3);
    const th = c.createOscillator(), tg = c.createGain(); th.type = "sine"; th.frequency.setValueAtTime(95, t); th.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    tg.gain.setValueAtTime(0.0001, t); tg.gain.linearRampToValueAtTime(0.16 * k, t + 0.006); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    th.connect(tg).connect(this.out); th.start(t); th.stop(t + 0.32);
  },
  humTo(v) { if (this.ready() && this.humG) this.humG.gain.setTargetAtTime(Math.min(0.03, v * 0.03), this.ctx.currentTime, 0.08); },
  tick() { if (!this.ready()) return; this.burst(this.ctx.currentTime, 0.012, 5200, 12, 0.03); },
  bell() { if (!this.ready()) return; this.zap(0.6); },
};

/* ---------------------------------------------------------------- boot: counts real loading work, skippable, failsafe */
function boot() {
  const el = $("#boot"), num = $("#bootNum"), bar = $("#bootBar"), log = $("#bootLog"), clk = $("#bootClock");
  const W = { land: 18, top: 12, health: 26, radar: 30, cat: 14 };   // v17: the 3D loads after first paint, so the boot never waits for it
  const got = {}; let v = 0, finished = false;
  const line = (k, val, ok = true) => { const li = document.createElement("li"); li.innerHTML = `<span>${k}</span><span class="dots"></span><b class="${ok ? "" : "bad"}">${esc(val)}</b>`; log.appendChild(li); };
  const MSG = {
    land: () => ["land mask", `${DATA.land.naturalWidth}×${DATA.land.naturalHeight} · natural earth 1:50m`], top: () => ["city lights", `${fmt(DATA.top.length)} cities`],
    health: () => ["engine ping", `${DATA.ping} ms`], radar: () => ["radar scan", `${DATA.radar.scanned} destinations · ${DATA.radar.rows.length} picks`],
    cat: () => ["catalog", `${DATA.cat.destinations.length} featured · 1,71,567 searchable`], gl: () => (DATA.THREE ? ["3D engine", `three r${DATA.THREE.REVISION} · local`] : ["photo ring", "CSS 3D · no WebGL needed"]),
  };
  const FAIL = { land: "land mask", top: "city lights", health: "engine ping", radar: "radar scan", cat: "catalog", gl: "3D engine" };
  Object.entries(LOAD).forEach(([k, p]) => p.then(() => { got[k] = 1; line(...MSG[k]()); }, () => { got[k] = 1; line(FAIL[k], k === "gl" ? "unavailable · 2D mode" : "offline · fallback", false); }));
  const done = () => {
    if (finished) return; finished = true;
    document.body.classList.add("done"); el.classList.add("out");
    setTimeout(() => el.remove(), 750); bus.dispatchEvent(new Event("booted")); snd.tick();
  };
  const skip = () => { if (performance.now() - T0 > 250) done(); };
  addEventListener("keydown", skip, { once: true }); el.addEventListener("pointerdown", skip);
  setTimeout(done, 4500);   // failsafe
  const tick = () => {
    if (finished) return;
    const goal = Object.keys(W).reduce((a, k) => a + (got[k] ? W[k] : 0), 0) / 100;
    v += (goal - v) * (REDUCED ? 1 : 0.12);
    num.textContent = String(Math.round(v * 100)).padStart(3, "0");
    bar.style.transform = `scaleX(${v})`;
    clk.textContent = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }) + " IST";
    if (goal >= 1 && v > 0.995 && performance.now() - T0 > (REDUCED ? 300 : 1400)) { num.textContent = "100"; bar.style.transform = "scaleX(1)"; setTimeout(done, 260); return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------------------------------------------------------------- reticle cursor (own loop) + magnetic buttons */
function reticle() {
  const r = $("#reticle"), xy = $("#retXY");
  if (!r || !FINE) return;
  document.body.appendChild(r);   // top-level, so no stacking context (Volt panel, dock, cards) can ever cover it
  document.body.classList.add("has-cur");
  let x = pointer.x, y = pointer.y;
  addEventListener("pointerover", (e) => r.classList.toggle("hot", !!e.target.closest("a, button, input, .mag, [role=radio]")));
  addEventListener("pointerdown", () => r.classList.add("down")); addEventListener("pointerup", () => r.classList.remove("down"));
  document.addEventListener("pointerleave", () => r.classList.remove("on")); document.addEventListener("pointerenter", () => r.classList.add("on"));
  r.classList.add("on");
  (function f() {
    requestAnimationFrame(f);
    if (document.hidden) return;
    const k = REDUCED ? 1 : 0.32; x += (pointer.x - x) * k; y += (pointer.y - y) * k;
    r.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    xy.textContent = `X ${String(Math.round(pointer.x)).padStart(4, "0")} · Y ${String(Math.round(pointer.y)).padStart(4, "0")}`;
  })();
}
function magnets() {
  if (!FINE || REDUCED) return;
  /* rects are measured once per scroll/resize (in page coords), never inside pointermove, so moving the mouse
     causes zero layout reads; work is batched into a single rAF */
  let items = [], dirty = true, queued = false;
  const measure = () => { items = $$("#landing .mag:not(.hbtn):not(.jbtn), .vbot .mag").map((el) => { const fixed = !!el.closest(".lnav, .vbot, .dock"); const t = el.style.transform; el.style.transform = ""; const b = el.getBoundingClientRect(); el.style.transform = t;
    return { el, fixed, x: b.left + b.width / 2 + (fixed ? 0 : scrollX), y: b.top + b.height / 2 + (fixed ? 0 : scrollY), reach: 95 + Math.max(b.width, b.height) / 2, pull: el.classList.contains("mod") ? 0.1 : 0.22, on: false }; }); dirty = false; };
  const run = () => {
    queued = false; if (dirty) measure();
    for (const it of items) {
      const cy = it.fixed ? it.y : it.y - scrollY; if (cy < -150 || cy > innerHeight + 150) { if (it.on) { it.el.style.transform = ""; it.on = false; } continue; }
      const dx = pointer.x - (it.fixed ? it.x : it.x - scrollX), dy = pointer.y - cy, near = dx * dx + dy * dy < it.reach * it.reach;
      if (near) { it.el.style.transform = `translate3d(${(dx * it.pull).toFixed(1)}px, ${(dy * it.pull).toFixed(1)}px, 0)`; it.on = true; }
      else if (it.on) { it.el.style.transform = ""; it.on = false; }
    }
  };
  const kick = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  addEventListener("pointermove", kick, { passive: true });
  addEventListener("resize", () => (dirty = true)); bus.addEventListener("booted", () => (dirty = true));
  new ResizeObserver(() => (dirty = true)).observe(document.body);
  setTimeout(() => (dirty = true), 1500);
}

/* ---------------------------------------------------------------- cipher-decode headings + count-ups */
const GLYPHS = "0123456789ABCDEF#$%";
function decode(el) {
  if (el.dataset.done) return; el.dataset.done = 1;
  if (REDUCED) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push({ n: walker.currentNode, t: walker.currentNode.nodeValue });
  // v23: no per-letter scramble for Hindi, Tamil, Arabic, Japanese and the other non-Latin scripts: it breaks their joined
  // letters and makes the browser re-shape the whole heading 45 times a second, which stuttered the scroll into each act.
  // Latin headings keep it, with their height held so the page below never reflows while the letters change.
  if (nodes.some((o) => /[^\u0000-\u024F\u2000-\u206F]/.test(o.t))) return;
  const keep = el.style.minHeight; el.style.minHeight = el.getBoundingClientRect().height + "px";
  // v22: a quick wave, not a wall of noise: done in ~0.4 s whatever the length, and only the 6 letters at the front of the
  // wave flicker, the rest already read as words
  const total = nodes.reduce((a, o) => a + o.t.length, 0), inc = Math.max(1.8, total / 18); let step = 0;
  const iv = setInterval(() => {
    step += inc; let off = 0;
    for (const o of nodes) {
      let s = "";
      for (let i = 0; i < o.t.length; i++) { const c = o.t[i]; s += c === " " || off + i < step || off + i > step + 6 ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0]; }
      o.n.nodeValue = s; off += o.t.length;
    }
    if (step >= total) { clearInterval(iv); nodes.forEach((o) => (o.n.nodeValue = o.t)); el.style.minHeight = keep; }
  }, 22);
}
// the proof cards: filled from the engine's season replay, then counted up when their act scrolls in
const proofEls = $$("[data-proof]");
function fillProof(p, recount) {
  const w = p && p.windows, t = p && p.season_total;
  if (!t) { if (!recount) proofEls.forEach((el) => { el.textContent = "—"; el.title = "the engine is waking up: reload in a minute"; }); return; }
  const v = { uplift: Math.round(t.profit_uplift_pct), unsold: Math.round(-t.unsold_cost_change_pct), spend: Math.round(-t.spend_change_pct),
              won: w.won, n: w.n };
  proofEls.forEach((el) => {
    const k = el.dataset.proof; if (!(k in v)) return;
    if (k === "n") { el.textContent = String(v.n); return; }
    if (recount && +el.dataset.count === v[k]) return;              // the live engine agrees: nothing to redo
    el.dataset.count = v[k]; delete el.dataset.done; el.textContent = "0";
    if (el.closest(".act.in")) countUp(el);   // already on screen: count now
  });
}
// the four-city season (cards and table)
(window.SS_PROOF_CITIES || Promise.resolve(null)).then((p) => {
  const T = p && p.total; if (!T) return;
  const v = { c_up: Math.round(T.profit_uplift_pct), c_upf: Math.round(T.profit_uplift_vs_smart_pct), c_won: T.won, c_n: T.n,
              c_per: (T.extra_profit_per_cr_spend / 1e5).toFixed(1) };
  proofEls.forEach((el) => {
    const k = el.dataset.proof; if (!(k in v)) return;
    if (k === "c_n" || k === "c_per") { el.textContent = String(v[k]); return; }
    el.dataset.count = v[k]; delete el.dataset.done; el.textContent = "0";
    if (el.closest(".act.in")) countUp(el);
  });
  const box = $("#proofCities"); if (!box) return;
  const t = (k, d) => (window.I18N ? I18N.t(k) : d), inr = window.SS_INR || ((x) => x);
  const tb = document.createElement("table"), hd = tb.createTHead().insertRow();
  [t("pr.th.city", "City"), t("pr.th.up", "vs today's rule"), t("pr.th.upf", "vs forecast only"), t("pr.th.won", "windows won")].forEach((h) => { const th = document.createElement("th"); th.textContent = h; hd.appendChild(th); });
  const body = tb.createTBody();
  p.cities.forEach((c) => { const r = body.insertRow();
    [c.name, `${c.profit_uplift_pct >= 0 ? "+" : ""}${Math.round(c.profit_uplift_pct)}% · ${inr(c.stockshock_profit)} vs ${inr(c.today_profit)}`,
     `${c.profit_uplift_vs_smart_pct >= 0 ? "+" : ""}${Math.round(c.profit_uplift_vs_smart_pct)}%`, `${c.won}/${c.n}`].forEach((x) => { r.insertCell().textContent = x; }); });
  box.replaceChildren(tb);
});

function countUp(el) {
  if (el.dataset.done || el.dataset.count == null) return; el.dataset.done = 1;
  const to = +el.dataset.count;
  if (REDUCED) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  (function f(t) { const k = Math.max(0, Math.min(1, (t - t0) / 1400)), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(f); })(t0);
}

/* ---------------------------------------------------------------- acts: reveal, scroll-spy dock, rail, film position */
const acts = { list: [], cur: 0 };
const actName = (a) => (window.I18N ? I18N.t("dock." + a) : String(a)).toUpperCase();
/* DOM acts (home, problem, features, how, demo, proof, faq) -> film positions of the 3D story
   (globe, problem, forecast bars, futures fan, frontier, demo beacon, wide proof shot) */
const FILM_MAP = [0, 1, 2, 4, 5, 6, 6];
const toFilm = (f) => { const i = Math.min(FILM_MAP.length - 2, Math.floor(f)), k = f - i; return FILM_MAP[i] + (FILM_MAP[i + 1] - FILM_MAP[i]) * k; };
const film = { f: 0, p: 0 };
function actsUI() {
  acts.list = $$("#landing .act");
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const s = e.target; s.classList.add("in");
    $$("[data-scramble]", s).forEach(decode); $$("[data-count]", s).forEach(countUp);
  }), { threshold: 0.4 });
  bus.addEventListener("booted", () => { acts.list.forEach((s) => io.observe(s)); setTimeout(() => demo.autorun(), 900); });
  const go = (id) => $(id).scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
  $$('#landing a[href^="#act-"]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); go(a.getAttribute("href")); }));
}
addEventListener("ss:lang", () => {
  try { snd.paint(); if (demo.plan) demo.render(demo.plan, demo.ms || 0); } catch (e) {}
  acts.list.filter((s) => s.classList.contains("in")).forEach((s) => $$("[data-scramble]", s).forEach((el) => { delete el.dataset.done; decode(el); }));
  const a = acts.cur; const h = $("#hudAct"); if (h) h.textContent = `ACT ${String(a).padStart(2, "0")} // ${actName(a)}`;
  if (FILM && typeof buildWire === "function") setTimeout(() => { try { buildWire(); } catch (e) {} }, 60);
});
addEventListener("ss:reel", () => { snd.zap(0.9); setTimeout(() => snd.crackle(0.5), 120); });
addEventListener("ss:meter", (e) => { const d = e.detail || {}; if (d.kind === "arc") snd.crackle(0.35 + (d.k || 0) * 0.4); else { snd.zap(0.55); bump("shock"); } });
let actC = null;
const remeasureActs = () => { actC = null; };
addEventListener("resize", remeasureActs);
if (window.ResizeObserver) new ResizeObserver(remeasureActs).observe(document.body);
let filmQueued = false;
const queueFilm = () => { if (!filmQueued) { filmQueued = true; requestAnimationFrame(() => { filmQueued = false; measureFilm(); }); } };
let globeFade = "";
function measureFilm() {
  if (!acts.list.length) return;
  const y = scrollY, H = innerHeight;
  if (!actC) actC = acts.list.map((s) => { let top = 0, e = s; while (e) { top += e.offsetTop; e = e.offsetParent; } return { top, h: s.offsetHeight }; });
  const c = actC.map((a) => a.top + a.h / 2 - H / 2);
  let f = 0;
  if (y <= c[0]) f = 0; else if (y >= c[c.length - 1]) f = c.length - 1;
  else for (let i = 0; i < c.length - 1; i++) if (y < c[i + 1]) { const t = clamp(((y - c[i]) / (c[i + 1] - c[i]) - 0.18) / 0.64, 0, 1); f = i + t * t * (3 - 2 * t); break; }
  film.f = toFilm(f); film.p = clamp(y / Math.max(1, document.documentElement.scrollHeight - H), 0, 1);
  const a = Math.round(f);
  if (a !== acts.cur) {
    acts.cur = a; bump("pulse");
    $$("#dock a").forEach((x) => x.classList.toggle("on", +x.dataset.a === a));
    $("#hudAct").textContent = `ACT ${String(a).padStart(2, "0")} // ${actName(a)}`;
  }
  $("#vrail").style.transform = `scaleY(${film.p})`;
  const gf = clamp((y - H * 0.3) / (H * 0.55), 0, 1), gs = gf.toFixed(3);   // no globe behind the hero photos: it fades in as you scroll past them
  if (gs !== globeFade) { globeFade = gs; $$(".gl").forEach((c) => (c.style.opacity = gs)); }
  $("#hudScroll").textContent = `SCROLL ${String(Math.round(film.p * 100)).padStart(3, "0")}`;
}
addEventListener("scroll", queueFilm, { passive: true }); addEventListener("resize", queueFilm);

/* ---------------------------------------------------------------- the wire: a circuit trace through acts 01→06, a spark rides it as you scroll */
const wire = { pts: [], cum: [], badges: [], total: 0, cur: 0, target: 0, last: performance.now(), lit: new Set(), host: null, ready: false };
function buildWire() {
  const host = (wire.host = $("#landing .acts")), svg = $("#wire");
  const hb = host.getBoundingClientRect(); wire.hostTop = hb.top + scrollY; wire.hostLeft = hb.left + scrollX;
  const off = (el) => { let x = 0, y = 0, e = el; while (e && e !== host) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return [x, y]; };   // layout position, ignores reveal transforms
  const B = $$("#landing .act:not(.act-hero) .act-no b").map((el) => { const [x, y] = off(el); return { el, x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2 }; });
  if (B.length < 2 || !hb.width) return;
  const C = 18, pts = [[B[0].x, B[0].y]], at = [0];
  for (let i = 1; i < B.length; i++) {
    const A = B[i - 1], Z = B[i], mid = A.y + (Z.y - A.y) * 0.55, dir = Math.sign(Z.x - A.x);
    if (Math.abs(Z.x - A.x) > 2 * C) pts.push([A.x, mid - C], [A.x + dir * C, mid], [Z.x - dir * C, mid], [Z.x, mid + C]);
    pts.push([Z.x, Z.y]); at.push(pts.length - 1);
  }
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const d = "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L");
  svg.setAttribute("width", hb.width); svg.setAttribute("height", host.scrollHeight); svg.setAttribute("viewBox", `0 0 ${hb.width} ${host.scrollHeight}`);
  ["wBase", "wGlow", "wLit"].forEach((id) => $("#" + id).setAttribute("d", d));
  const total = cum[cum.length - 1];
  ["wGlow", "wLit"].forEach((id) => { const e = $("#" + id); if (e) e.style.display = "none"; });   // drawn on #wireCv instead
  $("#wNodes").innerHTML = pts.map((p, i) => at.includes(i) ? `<circle class="w-pad" cx="${p[0]}" cy="${p[1]}" r="9"/>` : `<circle class="w-via" cx="${p[0]}" cy="${p[1]}" r="2.6"/>`).join("");
  Object.assign(wire, { pts, cum, total, badges: B.map((b, i) => ({ el: b.el, len: cum[at[i]] })), ready: true });
  wire.cur = Math.min(wire.cur, total);
  wireTarget(); if (REDUCED) wire.cur = wire.target;
  paintWire();
}
function wirePoint(L) {
  const { pts, cum } = wire; let i = 1; while (i < cum.length - 1 && cum[i] < L) i++;
  const k = clamp((L - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), 0, 1);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
}
function wireTarget() {   // the spark sits where the trace crosses 62% of the viewport height
  if (!wire.ready) return;
  const hostTop = wire.hostTop, anchor = scrollY + innerHeight * 0.62 - hostTop;
  const { pts, cum } = wire; let L = 0;
  if (anchor <= pts[0][1]) L = 0;
  else { L = wire.total; for (let i = 1; i < pts.length; i++) if (pts[i][1] >= anchor && pts[i][1] > pts[i - 1][1]) { L = cum[i - 1] + (cum[i] - cum[i - 1]) * clamp((anchor - pts[i - 1][1]) / (pts[i][1] - pts[i - 1][1]), 0, 1); break; } }
  wire.target = L;
}
/* the lit wire is drawn on a small viewport-sized canvas, only the part on screen: animating stroke-dashoffset on a
   page-tall SVG path forced the browser to repaint the whole path's area on every scroll frame (the main scroll lag) */
const wcv = $("#wireCv"), wg = wcv ? wcv.getContext("2d") : null; let wDPR = 1;
function sizeWire() { if (!wcv) return; wDPR = Math.min(devicePixelRatio || 1, 1.5); wcv.width = innerWidth * wDPR; wcv.height = innerHeight * wDPR; wire.drawnSY = -1; }
sizeWire(); addEventListener("resize", sizeWire);
function drawWireCanvas() {
  if (!wg || !wire.ready) return;
  const ox = wire.hostLeft - scrollX, oy = wire.hostTop - scrollY, { pts, cum } = wire, L = wire.cur, H = innerHeight;
  wg.setTransform(wDPR, 0, 0, wDPR, 0, 0); wg.clearRect(0, 0, innerWidth, H); wire.drawnSY = scrollY;
  if (L < 1) return;
  const y0 = pts[0][1] + oy, y1 = pts[pts.length - 1][1] + oy;
  const gr = wg.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "#ffd21f"); gr.addColorStop(0.5, "#2ee6f0"); gr.addColorStop(1, "#ffd21f");
  wg.beginPath(); let started = false;
  for (let i = 1; i < pts.length; i++) {
    if (cum[i - 1] >= L) break;
    const a = pts[i - 1], b = cum[i] <= L ? pts[i] : wirePoint(L), ay = a[1] + oy, by = b[1] + oy;
    if (Math.max(ay, by) < -20 || Math.min(ay, by) > H + 20) { started = false; continue; }   // off screen: skip
    if (!started) { wg.moveTo(a[0] + ox, ay); started = true; }
    wg.lineTo(b[0] + ox, by);
  }
  wg.lineJoin = wg.lineCap = "round";
  wg.strokeStyle = "rgba(255,210,31,.14)"; wg.lineWidth = 9; wg.stroke();
  wg.strokeStyle = gr; wg.lineWidth = 2; wg.stroke();
}
function paintWire() {
  drawWireCanvas();
  const [x, y] = wirePoint(wire.cur), h = $("#sparkHead");
  h.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; h.classList.toggle("off", wire.cur < 2);
  return [x, y];
}
function wireLoop() {
  requestAnimationFrame(wireLoop);
  if (!wire.ready || document.hidden) { wire.last = performance.now(); return; }
  const now = performance.now(), dt = Math.min(0.05, (now - wire.last) / 1000); wire.last = now;
  const prev = wire.cur, gap = wire.target - wire.cur;
  wire.cur = REDUCED ? wire.target : wire.cur + clamp(gap * Math.min(1, dt * 7), -2800 * dt, 2800 * dt);
  const speed = Math.abs(wire.cur - prev) / Math.max(dt, 1e-3);
  if (Math.abs(wire.cur - prev) < 0.05) { if (scrollY !== wire.drawnSY) drawWireCanvas(); if (!sparkfx.busy()) { snd.humTo(0); return; } }   // idle: only follow the page
  const [x, y] = paintWire(), vx = wire.hostLeft - scrollX + x, vy = wire.hostTop - scrollY + y;
  sparkfx.head(vx, vy, speed);
  snd.humTo(clamp(speed / 1600, 0, 1));
  if (speed > 120 && Math.random() < Math.min(0.5, speed / 5000)) snd.crackle(clamp(speed / 2000, 0.3, 1));
  wire.badges.forEach((b, i) => {
    const on = wire.cur >= b.len - 0.5;
    if (on && !wire.lit.has(i)) {
      wire.lit.add(i); b.el.classList.add("lit");
      if (wire.cur > prev) {   // arrived at the next act going down: arc, flash, shock
        const r = b.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        b.el.classList.remove("hit"); void b.el.offsetWidth; b.el.classList.add("hit");
        sparkfx.burst(cx, cy); snd.zap(); bump("shock", cx, cy);
      }
    } else if (!on && wire.lit.has(i)) { wire.lit.delete(i); b.el.classList.remove("lit"); }
  });
}
/* spark particles + lightning, drawn on a fixed canvas with additive blending */
const sparkfx = (() => {
  const c = $("#sparkfx"), g = c.getContext("2d"), DPR = Math.min(devicePixelRatio || 1, 2), P = [], bolts = [];
  let W = 0, H = 0, last = performance.now();
  const size = () => { W = innerWidth; H = innerHeight; c.width = W * DPR; c.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener("resize", size);
  const COL = ["255,210,31", "255,255,255", "46,230,240", "255,236,150"];
  const spark = (x, y, v, life) => { const a = Math.random() * Math.PI * 2; P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - v * 0.3, life, max: life, c: COL[(Math.random() * COL.length) | 0] }); };
  const bolt = (x, y, len) => { const a = Math.random() * Math.PI * 2, n = 7, pts = [[x, y]]; for (let i = 1; i <= n; i++) { const t = i / n; pts.push([x + Math.cos(a) * len * t + (Math.random() - 0.5) * 22, y + Math.sin(a) * len * t + (Math.random() - 0.5) * 22]); } bolts.push({ pts, life: 0.16 + Math.random() * 0.1 }); };
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!P.length && !bolts.length) { if (c._dirty) { g.clearRect(0, 0, W, H); c._dirty = false; } return; }
    c._dirty = true; g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life -= dt; if (p.life <= 0) { P.splice(i, 1); continue; }
      p.vy += 900 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
      const a = p.life / p.max;
      g.strokeStyle = `rgba(${p.c},${(a * 0.35).toFixed(3)})`; g.lineWidth = 4; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); g.stroke();
      g.strokeStyle = `rgba(${p.c},${a.toFixed(3)})`; g.lineWidth = 1.3; g.stroke();
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.life -= dt; if (b.life <= 0) { bolts.splice(i, 1); continue; }
      if (Math.random() < 0.3) continue;   // flicker
      g.beginPath(); b.pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = "rgba(46,230,240,.35)"; g.lineWidth = 5; g.stroke(); g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 1.2; g.stroke();
    }
    g.globalCompositeOperation = "source-over";
  }
  if (!REDUCED) requestAnimationFrame(frame);
  return {
    busy() { return P.length > 0 || bolts.length > 0; },
    head(x, y, speed) { if (REDUCED || speed < 60) return; const n = Math.min(6, speed / 380); for (let i = 0; i < n; i++) spark(x, y, 120 + Math.random() * 260, 0.25 + Math.random() * 0.35); if (speed > 900 && Math.random() < 0.08) bolt(x, y, 40 + Math.random() * 50); },
    burst(x, y) { if (REDUCED) return; for (let i = 0; i < 46; i++) spark(x, y, 160 + Math.random() * 520, 0.35 + Math.random() * 0.6); for (let i = 0; i < 5; i++) bolt(x, y, 60 + Math.random() * 110); },
  };
})();
function wireUI() {
  const rebuild = () => requestAnimationFrame(buildWire);
  bus.addEventListener("booted", () => setTimeout(rebuild, 60));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild);
  new ResizeObserver(rebuild).observe($("#landing .acts"));
  addEventListener("scroll", wireTarget, { passive: true });
  requestAnimationFrame(wireLoop);
}

/* ---------------------------------------------------------------- live radar ticker (real alerts, doubled for a seamless loop) */
function ticker() {
  const box = $("#tkIn");
  const fill = (items) => { const html = items.map((t) => `<span><i></i>${esc(t)}</span>`).join(""); box.innerHTML = html + html; box.classList.add("run"); };
  const live = (d) => fill((d.alerts.length ? d.alerts.map((a) => a.text) : d.rows.slice(0, 8).map((r) => `${r.dest} · ${r.product} · score ${r.score} · ${r.why.join(", ")}`)).slice(0, 10));
  const FACTS = () => [tt("lp.f1", "1,71,567 cities searchable"), tt("lp.f2", "60 futures tested per plan line"), tt("lp.f3", "HiGHS solver · worst-5% cap")];
  let shown = null;   // what the ticker shows, so a language switch can say it again in the new language
  addEventListener("ss:lang", () => { if (shown) shown(); });
  // while the engine wakes up the ticker says so, instead of claiming the radar is offline
  bus.addEventListener("radar-retry", () => { if (!box.classList.contains("live")) (shown = () => fill([tt("lp.wake", "Engine waking up · scanning every destination, live opportunities in a moment"), ...FACTS()]))(); }, { once: true });
  const later = () => setTimeout(() => getJSON(API + "/radar?limit=25", 30000).then((d) => { DATA.radar = d; box.classList.add("live"); shown = null; live(d); }, later), 60000);
  LOAD.radar.then(() => { box.classList.add("live"); shown = null; live(DATA.radar); },
    () => { (shown = () => fill([tt("lp.radarOff", "Live radar unavailable right now · trying again every minute"), ...FACTS()]))(); later(); });
}

/* ---------------------------------------------------------------- in-browser fallback: same method, simplified, clearly labelled */
function simulatePlan(sel, kind, risk) {
  let seed = [...sel.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const lat = sel.lat || 20, south = lat < 0;
  const names = kind === "hotel" ? [`${sel.name} business hotel`, `Airport hotel · ${sel.airport || "—"}`, `${sel.name} leisure hotel`] : kind === "flight" ? [`DEL→${sel.airport || "—"} seat block`] : [`${sel.name} city pass`, `Airport transfer · ${sel.airport || "—"}`];
  const cost = kind === "flight" ? 9800 : kind === "hotel" ? 7400 : 1900, mark = 1.38, live = 1.3, avail = 0.6;
  const lam = { careful: 1.2, balanced: 0.25, bold: 0 }[risk] ?? 0.25;
  const start = new Date(); start.setDate(start.getDate() + ((8 - start.getDay()) % 7 || 7));
  const products = names.map((name, pi) => {
    const base = 60 + rnd() * 90;
    const weeks = Array.from({ length: 8 }, (_, w) => {
      const d = new Date(start); d.setDate(d.getDate() + 7 * w);
      const m = d.getMonth(), season = 1 + 0.35 * Math.cos(((m - (south ? 0 : 6)) / 12) * 2 * Math.PI);
      const p50 = base * season * (pi === 0 ? 1 : 0.7), sd = 0.3 * p50;
      const S = Array.from({ length: 60 }, () => Math.max(0, p50 + sd * gauss())).sort((a, b) => a - b);
      const prof = (q) => S.map((D) => Math.min(D, q) * cost * mark + avail * Math.max(D - q, 0) * cost * (mark - live) - q * cost);
      const score = (q) => { const p = prof(q).sort((a, b) => a - b), mean = p.reduce((a, b) => a + b, 0) / 60, tail = (p[0] + p[1] + p[2]) / 3; return mean + lam * Math.min(0, tail); };
      let best = 0, bs = -Infinity; for (let k = 0; k <= 30; k++) { const q = Math.round(p50 * k / 20); const sc = score(q); if (sc > bs) { bs = sc; best = q; } }
      const qt = Math.round(base * (pi === 0 ? 1 : 0.7) * 1.05);
      const mean = (q) => prof(q).reduce((a, b) => a + b, 0) / 60, worst = (q) => { const p = prof(q).sort((a, b) => a - b); return -(p[0] + p[1] + p[2]) / 3; };
      return { week: d.toISOString().slice(0, 10), p10: S[6], p50, p90: S[53], q: best, q_today: qt, action: best >= 0.85 * p50 ? "BUY" : best > 0 ? "WAIT" : "SKIP", sell_price: cost * mark, drivers: [south && m < 3 ? "southern summer" : "season pattern", "simulated offline"], _m: [mean(best), mean(qt), worst(best), worst(qt), best * cost, qt * cost] };
    });
    return { name, kind, weeks };
  });
  const sum = (i) => products.reduce((a, p) => a + p.weeks.reduce((b, w) => b + w._m[i], 0), 0);
  const ss = { expected_profit: sum(0), worst5_loss: sum(2), spend: sum(4) }, td = { expected_profit: sum(1), worst5_loss: sum(3), spend: sum(5) };
  ss.roi_pct = (ss.expected_profit / Math.max(1, ss.spend)) * 100; td.roi_pct = (td.expected_profit / Math.max(1, td.spend)) * 100;
  return { kpis: { stockshock: ss, today: td }, products, scenarios: 60, seconds: 0, destination: { name: sel.name, airport: sel.airport, lat: sel.lat || 0, lon: sel.lon || 0 }, simulated: true };
}

const rememberPlace = (r) => { if (r && /^w\d+$/.test(String(r.id || r.city || ""))) fetch(((window.STOCKSHOCK_API || "") + "/api/atlas/add"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id || r.city }) }).catch(() => {}); };   // a place you pick anywhere joins the opportunity map
/* ---------------------------------------------------------------- live demo on the real engine */
const demo = {
  sel: { city: "w170658", name: "Cape Town", cc: "ZA", airport: "CPT", lat: -33.93, lon: 18.42 },
  kind: "hotel", mod: "hotels", risk: "balanced", ran: false, plan: null, ctl: null,
  autorun() { if (!this.ran) this.run(); },
  async run() {
    this.ran = true;
    const out = $("#dmOut"), st = $("#dmStatus");
    out.classList.add("busy");
    st.innerHTML = `<i class="dot busy"></i><span>${esc(tt("lp.busy", "FORECASTING · 60 FUTURES · SOLVING…"))}</span>`;
    const p = new URLSearchParams({ kinds: this.kind, risk: this.risk, weeks: 8 });
    if (this.sel.city) p.set("city", this.sel.city); else p.set("dest", this.sel.dest);
    if (this.ctl) this.ctl.abort(); this.ctl = new AbortController();
    const t0 = performance.now();
    try {
      const r = await fetch(`${API}/plan?${p}`, { signal: this.ctl.signal });
      const d = await r.json();
      if (!r.ok) throw Object.assign(new Error(d.detail || d.error || "engine error"), { engine: true });
      this.plan = d; this.ms = Math.round(performance.now() - t0); this.render(d, this.ms);
    } catch (e) {
      if (e.name === "AbortError") return;
      if (e.engine && /no flight/i.test(e.message)) { st.innerHTML = `<i class="dot err"></i><span>${esc(tt("lp.close", "TOO CLOSE TO FLY · TRY EXPERIENCES"))}</span>`; out.classList.remove("busy"); return; }
      const d = simulatePlan(this.sel, this.kind.split(",")[0], this.risk);   // engine unreachable: same method, in the browser
      this.plan = d; this.ms = Math.round(performance.now() - t0); this.render(d, this.ms);
    } finally { out.classList.remove("busy"); }
    const dd = this.plan && this.plan.destination;
    if (dd) bus.dispatchEvent(new CustomEvent("city", { detail: { lat: dd.lat, lon: dd.lon, name: dd.name, code: dd.airport } }));
    bump("shock", innerWidth / 2, innerHeight * 0.55); snd.bell();
  },
  render(d, ms) {
    const k = d.kpis, s = k.stockshock, t = k.today;
    const pct = (a, b, goodUp = true) => { const v = b ? ((a - b) / Math.abs(b)) * 100 : 0; const good = goodUp ? v >= 0 : v <= 0; return `<i class="${good ? "" : "neg"}">${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(0)}%</i>`; };
    const worst = (x) => (x <= 0 ? inr(-x) + " " + tt("lp.profit", "profit") : inr(x) + " " + tt("lp.loss", "loss")), TD = tt("lp.today", "TODAY");
    $("#dmKpis").innerHTML = [
      [tt("lp.k1", "EXPECTED PROFIT"), inr(s.expected_profit), `${TD} ${inr(t.expected_profit)} ${pct(s.expected_profit, t.expected_profit)}`],
      [tt("lp.k2", "WORST 5% OF WEEKS"), worst(s.worst5_loss), `${TD} ${worst(t.worst5_loss)}`],
      [tt("lp.k3", "CASH TIED UP"), inr(s.spend), `${TD} ${inr(t.spend)} ${pct(s.spend, t.spend, false)}`],
      [tt("lp.k4", "RETURN ON SPEND"), `${s.roi_pct.toFixed(0)}%`, `${TD} ${t.roi_pct.toFixed(0)}%`],
    ].map(([a, b, c]) => `<div class="dm-k"><span>${esc(a)}</span><b>${b}</b><small>${c}</small></div>`).join("");
    const prod = d.products[0];
    $("#dmProd").textContent = tt("lp.rangeOf", "{p} · RANGE vs PRE-BUY").replace("{p}", prod.name.toUpperCase());
    this.chart(prod);
    $("#dmLines").innerHTML = d.products.slice(0, 4).map((p) => {
      const w = p.weeks[0], label = { BUY: tt("lp.buy", "BUY"), WAIT: tt("lp.lock", "LOCK + LIVE"), SKIP: tt("lp.liveOnly", "LIVE ONLY") }[w.action] || w.action;
      return `<div class="dm-line"><span class="act-b ${w.action}">${label}</span><div><b>${esc(p.name)}</b><small>${esc((w.drivers || []).slice(0, 2).join(" · ") || tt("lp.steady", "steady week"))}</small></div><div class="q">${w.q} <span>vs ${w.q_today}</span><small>${esc(tt("lp.sell", "sell"))} ${inr(w.sell_price)}</small></div></div>`;
    }).join("");
    const dd = d.destination;
    $("#dmStatus").innerHTML = d.simulated
      ? `<i class="dot err"></i><span>${esc(tt("lp.sim", "ENGINE UNREACHABLE · OFFLINE SIMULATION IN YOUR BROWSER · ILLUSTRATIVE NUMBERS"))}</span>`
      : `<i class="dot ok"></i><span>${esc(dd.name.toUpperCase())} · ${esc(dd.airport || "")} · ${d.scenarios} FUTURES · ${d.seconds}s SERVER · ${ms} ms ROUND TRIP</span>`;
    $("#hudGeo").textContent = `${Math.abs(dd.lat).toFixed(2)}${dd.lat >= 0 ? "N" : "S"} ${Math.abs(dd.lon).toFixed(2)}${dd.lon >= 0 ? "E" : "W"} · ${dd.airport || ""}`;
    $("#dmOpen").hidden = !!d.simulated;
  },
  chart(p) {
    const W = 560, H = 190, L = 34, R = 8, T = 10, B = 22, ws = p.weeks;
    const max = Math.max(...ws.map((w) => Math.max(w.p90, w.q, w.q_today))) * 1.08 || 1;
    const X = (i) => L + (i + 0.5) * ((W - L - R) / ws.length), Y = (v) => H - B - (v / max) * (H - T - B), bw = ((W - L - R) / ws.length) * 0.42;
    const band = ws.map((w, i) => `${X(i)},${Y(w.p90)}`).join(" ") + " " + ws.map((w, i) => `${X(i)},${Y(w.p10)}`).reverse().join(" ");
    const line = (key) => ws.map((w, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(w[key]).toFixed(1)}`).join("");
    const svg = $("#dmSvg");
    svg.innerHTML = [0, 0.5, 1].map((k) => Math.round(max * k)).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(157,123,255,.15)"/><text x="${L - 6}" y="${Y(v) + 3}" text-anchor="end">${v}</text>`).join("") +
      `<polygon points="${band}" fill="rgba(46,230,240,.16)"/>` +
      ws.map((w, i) => `<rect class="qb" x="${X(i) - bw / 2}" width="${bw}" y="${Y(w.q)}" height="${Math.max(0, H - B - Y(w.q))}" fill="#ffd21f"/>`).join("") +
      `<path d="${line("p50")}" fill="none" stroke="#2ee6f0" stroke-width="2"/><path d="${line("q_today")}" fill="none" stroke="#ff3d81" stroke-width="1.6" stroke-dasharray="5 4"/>` +
      ws.map((w, i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${new Date(w.week + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</text>`).join("");
    if (!REDUCED) $$(".qb", svg).forEach((r, i) => { r.style.transformOrigin = `0 ${H - B}px`; r.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 700, delay: i * 40, easing: "cubic-bezier(.215,.61,.355,1)", fill: "both" }); });
  },
  pick(r) {
    this.sel = r.featured ? { dest: r.id, name: r.name, cc: r.cc, airport: r.airport, lat: r.lat, lon: r.lon } : { city: r.id, name: r.name, cc: r.cc, airport: r.airport, lat: r.lat, lon: r.lon };
    $("#dmCity").value = r.name; $("#dmCode").textContent = r.airport || "—"; this.run();
  },
  bind() {
    const inp = $("#dmCity"), box = $("#dmSug"); let tm, items = [], hi = -1;
    const show = () => { box.innerHTML = items.map((r, i) => `<button type="button" role="option" data-i="${i}" class="${i === hi ? "is-hi" : ""}"><span>${esc(r.name)}<small>${esc([r.region, r.country].filter((x, i, a) => x && a.indexOf(x) === i).join(", "))}</small></span><em>${esc(r.airport || "")}</em></button>`).join(""); box.classList.toggle("open", items.length > 0); const h = box.querySelector(".is-hi"); if (h) { const t = h.offsetTop, b = t + h.offsetHeight; if (t < box.scrollTop) box.scrollTop = t; else if (b > box.scrollTop + box.clientHeight) box.scrollTop = b - box.clientHeight; } };
    const pick = (r) => { items = []; show(); inp.blur(); rememberPlace(r); this.pick(r); };
    inp.addEventListener("input", () => {
      clearTimeout(tm); const q = inp.value.trim();
      if (q.length < 2) { items = []; show(); return; }
      tm = setTimeout(async () => { try { items = (await getJSON(`${API}/search?q=${encodeURIComponent(q)}&limit=6`, 4000)).results || []; } catch (e) { items = []; } hi = 0; show(); }, 160);
    });
    inp.addEventListener("keydown", (e) => {
      if (!items.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hi = (hi + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; show(); }
      if (e.key === "Enter") { e.preventDefault(); pick(items[Math.max(0, hi)]); }
      if (e.key === "Escape") { items = []; show(); }
    });
    inp.addEventListener("focus", () => inp.select());
    box.addEventListener("pointerdown", (e) => { const b = e.target.closest("button"); if (b) { e.preventDefault(); pick(items[+b.dataset.i]); } });
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".dm-box")) { items = []; show(); } });
    const seg = (id, fn) => $$(`#${id} button`).forEach((b) => b.addEventListener("click", () => { $$(`#${id} button`).forEach((x) => x.setAttribute("aria-checked", x === b)); fn(b); this.run(); }));
    seg("dmKind", (b) => { this.kind = b.dataset.v; this.mod = b.dataset.m; });
    seg("dmRisk", (b) => { this.risk = b.dataset.v; });
    $("#dmRun").addEventListener("click", () => this.run());
    $("#dmOpen").addEventListener("click", () => {
      const s = this.sel;
      try { sessionStorage.setItem("ss_handoff", JSON.stringify({ mod: this.mod, risk: this.risk, sel: s.city ? { city: s.city, name: s.name, cc: s.cc, airport: s.airport } : { dest: s.dest, name: s.name, cc: s.cc, airport: s.airport } })); } catch (e) {}
      location.href = "signin.html?next=" + encodeURIComponent("console.html#/console/" + this.mod);
    });
  },
};

/* ---------------------------------------------------------------- engine pill */
function livePill() {
  const pill = $("#livePill"), txt = $("#liveTxt");
  let say = () => (txt.textContent = tt("lp.conn", "CONNECTING…"));
  const set = (f) => { say = f; f(); };
  addEventListener("ss:lang", () => say());
  bus.addEventListener("health-retry", () => { if (!pill.classList.contains("on")) set(() => (txt.textContent = tt("lp.waking", "ENGINE WAKING UP…"))); }, { once: true });
  LOAD.health.then(() => { pill.classList.add("on"); set(() => (txt.textContent = tt("lp.online", "ENGINE ONLINE") + " · " + (DATA.ping > 5000 ? tt("lp.woke", "WOKE IN {s} S").replace("{s}", Math.round(DATA.ping / 1000)) : `${DATA.ping} MS`))); },
    () => { pill.classList.add("bad"); set(() => (txt.textContent = tt("lp.offline", "ENGINE OFFLINE · DEMO SIMULATES"))); });
  say();
}

/* ---------------------------------------------------------------- UI layer: everything below runs with or without WebGL */
snd.init(); boot(); reticle(); magnets(); actsUI(); if (FILM) wireUI(); ticker(); livePill(); demo.bind(); measureFilm();

/* ================================================================ 3D film */
if (FILM) LOAD.gl.then(async (THREE) => {
  try { await film3d(THREE); }
  catch (e) { console.warn("3D disabled:", e); noGL(); }
}, noGL);
else document.body.classList.add("no-gl", "lite");   // a static gradient behind the acts; nothing renders per frame
function noGL() {
  document.body.classList.add("no-gl");
  // no WebGL: the 2D film draws the same Earth (land dots, city lights, routes out of India) so the acts are never empty
  const show = (two) => { const n = $("#no3d"); n.textContent = two ? tt("lp.no3d", "NO WEBGL · 2D GLOBE · EVERYTHING ELSE WORKS") : tt("lp.no3dx", "3D UNAVAILABLE · EVERYTHING ELSE WORKS"); n.hidden = false; setTimeout(() => n.classList.add("fade"), 4000); };
  if (window.Film2D) window.Film2D($("#gl")).then((two) => { globeFade = ""; measureFilm(); show(two); }, () => show(false)); else show(false);
}

async function film3d(THREE) {
  const canvas = $("#gl");
  const R = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: "high-performance" });
  if (!R.getContext()) throw new Error("no WebGL context");
  /* adaptive resolution: start at ≤1.5x, then step down whenever frames run slow (and back up when there is headroom) */
  // v23: capped at 1x (0.85x on 4-core machines). A 125%/150% Windows laptop otherwise paints 1.5-2.3x the pixels for a
  // soft, moving backdrop, and that extra fill was the lag right when the Earth fades in
  const DPR_MAX = Math.min(devicePixelRatio || 1, LITE ? 0.85 : 1);
  // the shader backdrop is soft noise: it renders into a target at a fraction of the screen and is upscaled, which
  // cuts its per-pixel cost ~4-9x (it was ~60% of every frame); the sharp 3D on top stays at full resolution
  const BG_SCALE = LITE ? 0.34 : 0.5;
  let scrollAt = 0; addEventListener("scroll", () => (scrollAt = performance.now()), { passive: true });
  let DPR = DPR_MAX;
  R.setPixelRatio(DPR); R.setClearColor(0x07060f, 1);
  const gov = { acc: 0, n: 0, cool: 0, cap: LITE ? 1000 / 31 : 0 };   // cap = minimum ms between frames (30 fps when slow)
  const governor = (dt) => {
    gov.acc += dt; gov.n++; gov.cool -= dt;
    if (gov.n < 45 || gov.cool > 0) return;
    if (performance.now() - scrollAt < 600) { gov.acc = 0; gov.n = 0; return; }   // never reallocate the canvas mid-scroll (that IS a hitch)
    const avg = gov.acc / gov.n; gov.acc = 0; gov.n = 0;
    let next = DPR;
    if (avg > 1 / 45 && DPR > 0.75) next = Math.max(0.75, DPR - 0.25);
    else if (avg > 1 / 40 && DPR <= 0.75) gov.cap = 1000 / 31;   // already at the lowest resolution and still slow: steady 30 fps beats a ragged 40
    else if (avg < 1 / 58 && DPR < DPR_MAX) next = Math.min(DPR_MAX, DPR + 0.25);
    if (next !== DPR) { DPR = next; R.setPixelRatio(DPR); R.setSize(innerWidth, innerHeight, false); sizeBg(); gov.cool = 2; }
  };
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x07060f, 0.028);
  const cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 300);
  const C = { volt: new THREE.Color("#ffd21f"), pink: new THREE.Color("#ff3d81"), cyan: new THREE.Color("#2ee6f0"), violet: new THREE.Color("#9d7bff"), good: new THREE.Color("#3ee8a4") };
  const U = { uTime: { value: 0 }, uEnergy: { value: 0 }, uReveal: { value: 0 } };   // uReveal: how far down the page you are; city lights appear with it

  /* --- background: orthographic scene rendered first, then the 3D on top --- */
  const bgScene = new THREE.Scene(), bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bgU = { uTime: U.uTime, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2() }, uScroll: { value: 0 }, uShock: { value: 0 }, uShockAt: { value: new THREE.Vector2() }, uPulse: { value: 0 },
    uA: { value: C.violet }, uB: { value: C.cyan }, uC: { value: C.pink }, uD: { value: C.volt } };
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: bgU,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uScroll, uShock, uPulse; uniform vec2 uRes, uMouse, uShockAt; uniform vec3 uA, uB, uC, uD; varying vec2 vUv;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
      void main(){
        vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
        float t = uTime * 0.035;
        vec2 q = vec2(fbm(p * 1.3 + vec2(t, -t)), fbm(p * 1.3 + vec2(-t, t) + 4.1));
        float n = fbm(p * 1.7 + q * 1.8 + vec2(uScroll * 0.8, -t * 1.5));
        vec3 col = vec3(0.027, 0.024, 0.059);
        col += uA * smoothstep(0.42, 0.95, n) * (0.18 + 0.10 * uPulse);
        col += uB * smoothstep(0.55, 1.0, fbm(p * 2.4 - q + t * 1.2)) * 0.11;
        col += uC * pow(smoothstep(0.58, 1.0, n), 3.0) * (0.08 + 0.10 * sin(uScroll * 6.2831));
        float w = abs(sin((p.y * 2.6 + fbm(p * 2.8 + t * 3.0) * 2.2) * 3.14159 + uTime * 0.25));
        col += uD * pow(1.0 - w, 60.0) * 0.10 * smoothstep(0.35, 0.9, n);
        // ripple that follows the mouse, and a shock ring on events
        float m = length(p - uMouse);
        col += uA * 0.08 * exp(-m * m * 5.0) + uB * 0.035 * exp(-m * 3.0) * (0.5 + 0.5 * sin(m * 38.0 - uTime * 3.0));
        float sr = (1.0 - uShock) * 1.6, sd = length(p - uShockAt);
        col += uD * uShock * exp(-pow((sd - sr) * 14.0, 2.0)) * 0.55;
        // HUD grid, brighter near the cursor
        vec2 g = abs(fract(p * 7.0 + 0.5) - 0.5); float gl = 1.0 - smoothstep(0.0, 0.018, min(g.x, g.y));
        col += vec3(0.45, 0.4, 0.85) * gl * (0.02 + 0.06 * exp(-m * m * 6.0));
        col *= 1.0 - 0.7 * dot(vUv - 0.5, vUv - 0.5);
        col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.022;
        gl_FragColor = vec4(col, 1.0);
      }`,
  })));
  const bgRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const blitScene = new THREE.Scene();
  blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tBg: { value: bgRT.texture } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tBg; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tBg, vUv); }` })));
  function sizeBg(d = DPR) { const w = Math.max(2, Math.round(innerWidth * d * BG_SCALE)), h = Math.max(2, Math.round(innerHeight * d * BG_SCALE)); bgRT.setSize(w, h); bgU.uRes.value.set(w, h); }
  sizeBg();
  // v23: the canvas is never resized while scrolling. v15 dropped to 0.65x on every scroll start and back 250 ms after
  // it stopped; each switch reallocated the full-screen canvas and its backdrop target, a dropped frame exactly as you
  // begin to scroll (the hitch when the Earth appears). The governor below only changes resolution when the page is still.
  function drawFrame() {
    R.autoClear = false; R.clear(); drawBg(); R.clearDepth(); R.render(scene, cam); R.autoClear = true;
  }
  const drawBg = () => { R.setRenderTarget(bgRT); R.render(bgScene, bgCam); R.setRenderTarget(null); R.render(blitScene, bgCam); };

  /* --- helpers --- */
  const RG = 2;
  const ll = (lat, lon, r = RG) => { const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180; return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th)); };
  function label(text, color = "#ffd21f", h = 0.22) {
    const c = document.createElement("canvas"), g = c.getContext("2d"), f = '500 44px "IBM Plex Mono", ui-monospace, monospace';
    g.font = f; const w = Math.ceil(g.measureText(text).width) + 28; c.width = w; c.height = 64;
    g.font = f; g.fillStyle = "rgba(7,6,15,.72)"; g.fillRect(0, 0, w, 64); g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, 62);
    g.fillStyle = color; g.textBaseline = "middle"; g.fillText(text, 14, 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(h * w / 64, h, 1); return s;
  }
  const SUN = new THREE.Vector3(-0.62, 0.38, 0.68).normalize();
  const pointsMat = (size, facing = true, night = false) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uEnergy: U.uEnergy, uReveal: U.uReveal, uSize: { value: size * DPR }, uSun: { value: SUN } },
    vertexShader: `attribute vec3 color; attribute float seed; uniform float uTime, uSize, uEnergy, uReveal; uniform vec3 uSun; varying vec3 vC; varying float vA;
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
        vec3 n = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        float face = ${facing ? "smoothstep(0.0, 0.3, dot(n, normalize(cameraPosition - wp.xyz)))" : "1.0"};
        float nightW = ${night ? "mix(0.35, 1.35, smoothstep(0.25, -0.35, dot(n, uSun))) * smoothstep(seed - 0.04, seed, uReveal)" : "1.0"};
        vA = face * nightW * (0.55 + 0.45 * sin(uTime * 1.7 + seed * 40.0)) * (1.0 + 0.8 * uEnergy); vC = color;
        gl_PointSize = uSize * (0.75 + 0.5 * fract(seed * 13.7)) * (1.0 + 0.35 * uEnergy) * (6.0 / -mv.z); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vC, smoothstep(0.5, 0.0, r) * vA); }`,
  });
  const cloud = (pos, col, seed, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 1)); return new THREE.Points(g, mat); };

  /* --- the Earth: Natural Earth land mask -> shader dot-matrix continents, day/night, glint, clouds, atmosphere --- */
  const top = await LOAD.top.catch(() => []);
  const landImg = await LOAD.land.catch(() => null);
  const landTex = landImg ? new THREE.Texture(landImg) : null;
  if (landTex) { landTex.needsUpdate = true; landTex.anisotropy = 4; landTex.minFilter = THREE.LinearFilter; landTex.generateMipmaps = false; }
  const globe = new THREE.Group(); scene.add(globe);
  const earthU = { uLand: { value: landTex }, uHasLand: { value: landTex ? 1 : 0 }, uSun: { value: SUN }, uTime: U.uTime, uEnergy: U.uEnergy,
    uCyan: { value: C.cyan }, uViolet: { value: C.violet }, uVolt: { value: C.volt }, uPink: { value: C.pink } };
  const earth = new THREE.Mesh(new THREE.SphereGeometry(RG, LITE ? 80 : 128, LITE ? 56 : 88), new THREE.ShaderMaterial({
    uniforms: earthU,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vO; varying vec3 vW;
      void main(){ vUv = uv; vO = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uLand; uniform float uHasLand, uTime, uEnergy; uniform vec3 uSun, uCyan, uViolet, uVolt, uPink;
      varying vec2 vUv; varying vec3 vN; varying vec3 vO; varying vec3 vW;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ v += a * n3(p); p *= 2.07; a *= 0.5; } return v + 0.0625; }   // 3 octaves: clouds read the same, a quarter less work per pixel
      void main(){
        const float PI = 3.14159265;
        vec3 n = normalize(vN), V = normalize(cameraPosition - vW), S = normalize(uSun);
        float sd = dot(n, S), day = smoothstep(-0.2, 0.45, sd), ndv = max(dot(n, V), 0.0);
        vec4 L = uHasLand > 0.5 ? texture2D(uLand, vUv) : vec4(0.0);
        // dot-matrix continents: ~1.6 degree cells, columns shrink with latitude so dots stay round
        float rows = 112.0, r = floor(vUv.y * rows), latc = ((r + 0.5) / rows - 0.5) * PI;
        float cols = max(6.0, floor(rows * 2.0 * cos(latc))), cI = floor(vUv.x * cols);
        vec2 cell = vec2(fract(vUv.x * cols), fract(vUv.y * rows)) - 0.5;
        float landAt = uHasLand > 0.5 ? texture2D(uLand, vec2((cI + 0.5) / cols, (r + 0.5) / rows)).r : 0.0;
        float tw = 0.75 + 0.25 * sin(uTime * 2.0 + cI * 1.7 + r * 3.1);
        float dotm = (1.0 - smoothstep(0.2, 0.36, length(cell))) * step(0.5, landAt);
        // ocean: deep navy, lifting toward the sun, turquoise shelves along coasts
        vec3 col = mix(vec3(0.010, 0.014, 0.045), vec3(0.020, 0.060, 0.140), day);
        col += uCyan * L.g * (0.05 + 0.10 * day);
        // continents: a soft body beneath the dots
        col = mix(col, mix(vec3(0.035, 0.03, 0.09), vec3(0.09, 0.075, 0.20), day), L.r * 0.9);
        float lat = (vUv.y - 0.5) * PI;
        vec3 dc = mix(uCyan, uViolet, smoothstep(-0.9, 0.9, lat + 0.25 * sin(vUv.x * 18.0)));
        float scan = exp(-pow((vUv.y - fract(uTime * 0.035)) * 70.0, 2.0));
        col += dc * dotm * tw * (0.22 + 0.85 * day + 0.9 * scan + 0.7 * uEnergy);
        col += uVolt * dotm * (1.0 - day) * 0.10;                                   // warm night continents
        // sun glint on water
        float spec = pow(max(dot(reflect(-S, n), V), 0.0), 140.0) * (1.0 - L.r) * day;
        col += vec3(0.65, 0.92, 1.0) * spec * 0.45;
        // drifting clouds (object space, so they turn with the Earth)
        float cl = smoothstep(0.55, 0.8, fbm(normalize(vO) * 3.0 + vec3(uTime * 0.010, 0.0, uTime * 0.006)));
        col = mix(col, vec3(0.78, 0.84, 1.0) * (0.10 + 0.55 * day), cl * 0.26);
        // graticule every 15 degrees
        vec2 gq = vec2(vUv.x * 24.0, vUv.y * 12.0), gw = abs(fract(gq) - 0.5) / max(fwidth(gq), 1e-4);
        col += uCyan * (1.0 - min(min(gw.x, gw.y), 1.0)) * 0.045;
        // sunset band on the terminator, then a rim of atmosphere
        col += mix(uPink, uVolt, 0.45) * exp(-sd * sd * 55.0) * 0.16;
        float rim = pow(1.0 - ndv, 3.2);
        col += mix(uViolet, uCyan, 0.5 + 0.5 * sd) * rim * (0.85 + 0.9 * uEnergy);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  globe.add(earth);
  // outer halo: brightest just outside the limb, warmer toward the sun
  const atmoMat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: C.violet }, uB: { value: C.cyan }, uEnergy: U.uEnergy, uSun: { value: SUN } },
    vertexShader: `varying vec3 vNv; varying vec3 vPv; varying vec3 vNw; void main(){ vNv = normalize(normalMatrix * normal); vNw = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vPv = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uA, uB, uSun; uniform float uEnergy; varying vec3 vNv; varying vec3 vPv; varying vec3 vNw;
      void main(){ float d = dot(vNv, normalize(-vPv)); float i = pow(clamp(-d / 0.52, 0.0, 1.0), 2.6);
        float sunny = 0.55 + 0.75 * max(dot(vNw, normalize(uSun)), 0.0);
        vec3 c = mix(uA, uB, 0.55) * i * sunny * (1.0 + 0.8 * uEnergy); gl_FragColor = vec4(c, i * 0.9); }`,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(RG * 1.17, 96, 64), atmoMat); scene.add(atmo);
  // city lights: brighter on the night side
  { const pos = [], col = [], seed = []; top.slice(0, LITE ? 300 : 700).forEach((t, i) => { const v = ll(t[3], t[4], RG * 1.003); pos.push(v.x, v.y, v.z); const c = i < 80 ? C.volt : C.volt.clone().lerp(C.pink, 0.3); col.push(c.r, c.g, c.b); seed.push(0.04 + 0.96 * i / (LITE ? 300 : 700)); }); globe.add(cloud(pos, col, seed, pointsMat(10, true, true))); }
  // a tilted data ring and three satellites
  const ring = new THREE.Group(); ring.rotation.set(1.18, 0.0, 0.32); scene.add(ring);
  { const n = LITE ? 700 : 1600, pos = [], col = [], seed = []; for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = RG * (1.42 + Math.pow(Math.random(), 2) * 0.5); pos.push(Math.cos(a) * r, (Math.random() - 0.5) * 0.035, Math.sin(a) * r); const c = [C.volt, C.cyan, C.violet][i % 3]; col.push(c.r, c.g, c.b); seed.push(Math.random()); } ring.add(cloud(pos, col, seed, pointsMat(4.2, false))); }
  const sats = [[RG * 1.32, 0.9, 0.2, 0.55, C.cyan], [RG * 1.55, -0.6, 1.4, 0.36, C.volt], [RG * 1.24, 0.25, -1.0, 0.8, C.pink]].map(([r, ix, iz, sp, color]) => {
    const g = new THREE.Group(); g.rotation.set(ix, 0, iz); scene.add(g);
    const orbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * Math.PI * 2) * r, 0, Math.sin(i / 128 * Math.PI * 2) * r))), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
    const dot = cloud([r, 0, 0], [color.r, color.g, color.b], [0.5], pointsMat(26, false)); g.add(orbit, dot);
    return { g, dot, r, sp, a: Math.random() * 6.28 };
  });
  // route arcs out of India's hubs: faint trails plus a bright travelling head on each
  const HUBS = [[28.56, 77.1], [19.09, 72.87], [13.2, 77.7]];
  const arcs = [];
  {
    const arcMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uEnergy: U.uEnergy },
      vertexShader: `attribute float aT; attribute float aS; attribute vec3 color; varying float vT; varying float vS; varying vec3 vC; void main(){ vT = aT; vS = aS; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uEnergy; varying float vT; varying float vS; varying vec3 vC; void main(){ float h = fract(uTime * (0.16 + 0.2 * uEnergy) + vS); float d = vT - h; float head = smoothstep(-0.28, 0.0, d) * (1.0 - smoothstep(0.0, 0.01, d)); gl_FragColor = vec4(vC, 0.07 + head * 0.9); }`,
    });
    const pos = [], aT = [], aS = [], col = [], N = 64, cols = [C.volt, C.pink, C.cyan];
    top.slice(0, 160).filter((_, i) => i % 6 === 0).slice(0, 24).forEach((d, k) => {
      const a = ll(...HUBS[k % 3], RG * 1.003), b = ll(d[3], d[4], RG * 1.003), mid = a.clone().add(b).multiplyScalar(0.5);
      if (mid.length() < 0.2) mid.set(0, 1, 0); mid.normalize().multiplyScalar(RG + 0.18 + a.distanceTo(b) * 0.34);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b), pts = curve.getPoints(N), s = Math.random(), c = cols[k % 3];
      for (let i = 0; i < N; i++) [pts[i], pts[i + 1]].forEach((p, j) => { pos.push(p.x, p.y, p.z); aT.push((i + j) / N); aS.push(s); col.push(c.r, c.g, c.b); });
      arcs.push({ curve, s, c });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 1)); g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    globe.add(new THREE.LineSegments(g, arcMat));
  }
  const heads = cloud(arcs.flatMap(() => [0, 0, 0]), arcs.flatMap((a) => [a.c.r, a.c.g, a.c.b]), arcs.map(() => 0.5), pointsMat(22, false)); globe.add(heads);
  const headPos = heads.geometry.attributes.position, tmpV = new THREE.Vector3();
  // hub beacons
  HUBS.forEach(([la, lo]) => { const p = ll(la, lo, RG * 1.006), m = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 32), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(p); m.lookAt(p.clone().multiplyScalar(2)); m.userData.hub = true; m.userData.o = Math.random(); globe.add(m); });
  // act 1: pulses on busy cities
  const pulses = top.slice(0, 40).filter((_, i) => i % 4 === 1).map((t, i) => {
    const p = ll(t[3], t[4], RG * 1.01), m = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 48), new THREE.MeshBasicMaterial({ color: i % 2 ? C.pink : C.volt, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(p); m.lookAt(p.clone().multiplyScalar(2)); m.userData.o = Math.random(); globe.add(m); return m;
  });

  /* --- the centrepiece: today's real radar opportunities as instanced shards, hover for detail, click to plan --- */
  const warm = { pending: false };   // v23: set when something new joins the scene (the radar shards arrive later)
  const shards = { mesh: null, rows: [], base: [], hover: -1 };
  const KIND_C = { flight: C.volt, hotel: C.cyan, activity: C.violet, transfer: C.pink };
  LOAD.radar.then(() => LOAD.cat).then(() => {
    const where = Object.fromEntries(DATA.cat.destinations.map((d) => [d.id, d]));
    const rows = DATA.radar.rows.filter((r) => where[r.dest_id]);
    if (!rows.length) return;
    const geo2 = new THREE.ConeGeometry(0.034, 1, 4, 1); geo2.translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo2, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), rows.length);
    const seen = {};
    rows.forEach((r, i) => {
      const d = where[r.dest_id], n = (seen[r.dest_id] = (seen[r.dest_id] || 0) + 1) - 1;
      const p = ll(d.lat + n * 0.9, d.lon + n * 1.1, RG * 1.005), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
      const h = 0.12 + (r.score / 100) * 0.55, o = new THREE.Object3D(); o.position.copy(p); o.quaternion.copy(q); o.scale.set(1, h, 1); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, (KIND_C[r.kind] || C.volt).clone()); shards.base.push({ p, q, h, d });
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    globe.add(mesh); shards.mesh = mesh; shards.rows = rows; warm.pending = true;
  }).catch(() => {});
  const tip = $("#tip3d"), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const setShard = (i, k) => { if (i < 0 || !shards.mesh) return; const b = shards.base[i], o = new THREE.Object3D(); o.position.copy(b.p); o.quaternion.copy(b.q); o.scale.set(k, b.h * k, k); o.updateMatrix(); shards.mesh.setMatrixAt(i, o.matrix); shards.mesh.instanceMatrix.needsUpdate = true; };
  function hoverShards() {
    if (!shards.mesh || drag || acts.cur > 1 || !FINE) { if (shards.hover >= 0) { setShard(shards.hover, 1); shards.hover = -1; tip.hidden = true; document.body.classList.remove("on-shard"); } return; }
    ndc.set(pointer.nx, pointer.ny); ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObject(shards.mesh, false)[0], i = hit ? hit.instanceId : -1;
    if (i !== shards.hover) {
      setShard(shards.hover, 1); shards.hover = i; setShard(i, 1.6);
      document.body.classList.toggle("on-shard", i >= 0);
      if (i >= 0) {
        const r = shards.rows[i];
        tip.innerHTML = `<span class="tk">${esc(r.kind.toUpperCase())} · SCORE ${r.score}</span><b>${esc(r.dest)}</b><em>${esc(r.product)}</em><small>${esc(r.why.join(" · "))}</small><small>BEST WEEK ${esc(new Date(r.best_week + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }))} · MARGIN ${r.margin_pct.toFixed(0)}% · CLICK TO PLAN</small>`;
        tip.hidden = false; snd.tick();
      } else tip.hidden = true;
    }
    if (i >= 0) tip.style.transform = `translate(${Math.min(pointer.x + 22, innerWidth - 300)}px, ${Math.min(pointer.y + 18, innerHeight - 150)}px)`;
  }
  addEventListener("click", (e) => {
    if (shards.hover < 0 || e.target.closest("a, button, input")) return;
    const r = shards.rows[shards.hover], d = shards.base[shards.hover].d;
    const kindBtn = { flight: "flight", hotel: "hotel", activity: "activity,transfer", transfer: "activity,transfer" }[r.kind];
    $$("#dmKind button").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === kindBtn));
    demo.kind = kindBtn; demo.mod = { flight: "flights", hotel: "hotels" }[r.kind] || "experiences";
    demo.pick({ id: d.id, name: d.name, cc: d.cc, airport: d.airport, lat: d.lat, lon: d.lon, featured: true });
    bump("shock"); $("#act-4").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
  });

  // act 5: beacon on the demo city
  const beacon = new THREE.Group(); beacon.visible = false; globe.add(beacon);
  const bLine = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.9, 8), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })); bLine.position.y = 0.45; beacon.add(bLine);
  const bRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 48), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); bRing.rotation.x = -Math.PI / 2; beacon.add(bRing);
  let bLabel = label("CPT · CAPE TOWN", "#ffd21f", 0.16); bLabel.position.y = 1.02; beacon.add(bLabel);
  let globeAim = null, cityPlaced = false;
  const placeBeacon = ({ lat, lon, name, code }) => {
    const p = ll(lat, lon); beacon.position.copy(p); beacon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
    beacon.remove(bLabel); bLabel.material.map.dispose(); bLabel = label(`${code || ""} · ${String(name).toUpperCase()}`, "#ffd21f", 0.16); bLabel.position.y = 1.02; beacon.add(bLabel);
    globeAim = { y: -Math.atan2(p.x, p.z), x: clamp(lat * Math.PI / 180 * 0.6, -0.6, 0.6) }; cityPlaced = true;
  };
  bus.addEventListener("city", (e) => placeBeacon(e.detail));
  if (demo.plan) { const d = demo.plan.destination; placeBeacon({ lat: d.lat, lon: d.lon, name: d.name, code: d.airport }); }

  /* --- act 2: the forecast band --- */
  const P2 = new THREE.Vector3(10, 0, -7), fc = new THREE.Group(); fc.position.copy(P2); scene.add(fc);
  const Wk = 24, sx = 0.27, xs = (i) => (i - (Wk - 1) / 2) * sx;
  const p50 = Array.from({ length: Wk }, (_, i) => 1.1 + 0.55 * Math.sin(i / 3.2) + 0.9 * Math.exp(-((i - 15) ** 2) / 6)), lo = p50.map((v, i) => v * (0.62 - 0.01 * i)), hi = p50.map((v, i) => v * (1.42 + 0.012 * i));
  { const pos = [], idx = []; for (let i = 0; i < Wk; i++) { pos.push(xs(i), lo[i], 0, xs(i), hi[i], 0); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    fc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }))); }
  const curveLine = (arr, color, z = 0.01, dashed = false) => { const g = new THREE.BufferGeometry().setFromPoints(arr.map((v, i) => new THREE.Vector3(xs(i), v, z))); const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.12, gapSize: 0.08 }) : new THREE.LineBasicMaterial({ color })); if (dashed) l.computeLineDistances(); fc.add(l); };
  curveLine(p50, C.cyan); curveLine(lo, C.cyan.clone().multiplyScalar(0.5)); curveLine(hi, C.cyan.clone().multiplyScalar(0.5));
  curveLine(Array.from({ length: Wk }, (_, i) => 1.55 + 0.12 * Math.sin(i / 4)), C.pink, 0.02, true);
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(sx * 0.55, 1, sx * 0.55), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, opacity: 0.85 }), Wk); fc.add(bars);
  const qv = p50.map((v, i) => v * (0.82 + 0.1 * Math.sin(i))), dummy = new THREE.Object3D(); let barsK = -1;
  const setBars = (k) => { if (Math.abs(k - barsK) < 0.004) return; barsK = k; for (let i = 0; i < Wk; i++) { const h = Math.max(0.001, qv[i] * clamp(k * 1.6 - i / Wk * 0.6, 0, 1)); dummy.position.set(xs(i), h / 2, -0.12); dummy.scale.set(1, h, 1); dummy.updateMatrix(); bars.setMatrixAt(i, dummy.matrix); } bars.instanceMatrix.needsUpdate = true; };
  setBars(0);
  const fcGrid = new THREE.GridHelper(8, 16, 0x3a3163, 0x1d1838); fcGrid.position.set(0, 0, 0.6); fcGrid.scale.z = 0.25; fc.add(fcGrid);
  [["P90 HIGH", hi[Wk - 1] + 0.15, "#2ee6f0"], ["P50 LIKELY", p50[Wk - 1] + 0.12, "#2ee6f0"], ["TODAY'S RULE", 1.8, "#ff3d81"]].forEach(([t, y, c]) => { const s = label(t, c, 0.17); s.position.set(xs(Wk - 1) + 0.75, y, 0); fc.add(s); });
  const fest = label("FESTIVAL · DEMAND SPIKE", "#ffd21f", 0.15); fest.position.set(xs(15), hi[15] + 0.35, 0); fc.add(fest);

  /* --- act 3: sixty futures --- */
  const P3 = new THREE.Vector3(19, 0, -14), fan = new THREE.Group(); fan.position.copy(P3); scene.add(fan);
  const FN = 60, FS = 46, fanLines = [];
  for (let k = 0; k < FN; k++) {
    let y = 0, v = 0; const pts = [], z = (Math.random() - 0.5) * 1.4;
    for (let i = 0; i <= FS; i++) { v += (Math.random() - 0.5) * 0.09 + (k / FN - 0.5) * 0.004; y += v * 0.35; pts.push(new THREE.Vector3(-2.4 + i * (4.8 / FS), y * (0.4 + i / FS), z * i / FS)); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.violet.clone().lerp(C.cyan, k / FN), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    l.userData.n = pts.length; l.geometry.setDrawRange(0, 0); fan.add(l); fanLines.push(l);
  }
  const worstBand = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.9), new THREE.MeshBasicMaterial({ color: C.pink, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })); worstBand.position.set(0, -1.15, 0); fan.add(worstBand);
  const fl1 = label("60 FUTURES / LINE", "#2ee6f0", 0.17); fl1.position.set(-1.6, 1.25, 0); fan.add(fl1);
  const fl2 = label("WORST 5% · CVaR95", "#ff3d81", 0.15); fl2.position.set(1.4, -1.25, 0.4); fan.add(fl2);
  const origin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: C.volt })); origin.position.set(-2.4, 0, 0); fan.add(origin);

  /* --- act 4: the efficient frontier --- */
  const P4 = new THREE.Vector3(28, 0, -21), fr = new THREE.Group(); fr.position.copy(P4); scene.add(fr);
  const frCurve = new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => { const x = i / 29; return new THREE.Vector3(-2.2 + x * 4.4, -0.9 + 2.1 * (1 - Math.pow(1 - x, 2.4)), 0); }));
  const frTube = new THREE.Mesh(new THREE.TubeGeometry(frCurve, 160, 0.025, 8, false), new THREE.MeshBasicMaterial({ color: C.cyan })); frTube.geometry.setDrawRange(0, 0); fr.add(frTube);
  const node = (u, color, r, text) => { const p = frCurve.getPoint(u), m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), new THREE.MeshBasicMaterial({ color })); m.position.copy(p); fr.add(m); const s = label(text, "#" + color.getHexString(), 0.15); s.position.copy(p).add(new THREE.Vector3(0, 0.32, 0)); fr.add(s); m.userData = { s, u }; return m; };
  const nodes = [node(0.28, C.cyan, 0.07, "CAREFUL"), node(0.55, C.volt, 0.11, "BALANCED ★"), node(0.86, C.pink, 0.07, "BOLD")];
  const today = new THREE.Mesh(new THREE.SphereGeometry(0.08, 20, 16), new THREE.MeshBasicMaterial({ color: C.pink })); today.position.set(1.3, -0.75, 0); fr.add(today);
  const todayL = label("TODAY'S RULE", "#ff3d81", 0.15); todayL.position.set(1.3, -1.08, 0); fr.add(todayL);
  const arrow = new THREE.Line(new THREE.BufferGeometry().setFromPoints([today.position.clone(), nodes[1].position.clone()]), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.7 })); arrow.computeLineDistances(); fr.add(arrow);
  const frGrid = new THREE.GridHelper(6, 12, 0x3a3163, 0x1d1838); frGrid.rotation.x = Math.PI / 2; frGrid.position.z = -0.25; fr.add(frGrid);
  const axX = label("RISK →", "#9b95b8", 0.13); axX.position.set(2.4, -1.45, 0); fr.add(axX);
  const axY = label("PROFIT ↑", "#9b95b8", 0.13); axY.position.set(-2.6, 1.45, 0); fr.add(axY);

  /* --- star dust along the flight path --- */
  { const n = LITE ? 600 : 1400, pos = [], col = [], seed = []; for (let i = 0; i < n; i++) { pos.push(-14 + Math.random() * 56, (Math.random() - 0.5) * 22, 12 - Math.random() * 48); const c = [C.violet, C.cyan, C.volt, C.pink][i % 4]; col.push(c.r, c.g, c.b); seed.push(Math.random()); } scene.add(cloud(pos, col, seed, pointsMat(5, false))); }

  /* --- camera keyframes, one per act: [position, look-at]; lerped by scroll with smoothstep --- */
  const K = [
    [[-2.5, 0.35, 9.0], [-2.5, 0, 0]],
    [[2.6, 1.2, 7.4], [2.6, 0.1, 0]],
    [[P2.x - 2.6, 1.3, P2.z + 7.6], [P2.x - 2.6, 1.05, P2.z]],
    [[P3.x + 2.0, 0.5, P3.z + 8.8], [P3.x + 2.0, 0.1, P3.z]],
    [[P4.x + 2.4, 0.5, P4.z + 7.8], [P4.x + 2.4, 0.25, P4.z]],   // v18: the frontier sits LEFT of the How-it-works text (it was hidden under it)
    [[0, 0.9, 8.6], [0, -0.4, 0]],
    [[16, 16, 26], [15, -2, -11]],
  ].map(([p, l]) => [new THREE.Vector3(...p), new THREE.Vector3(...l)]);
  const camCurve = new THREE.CatmullRomCurve3(K.map((k) => k[0]), false, "centripetal", 0.4), lookCurve = new THREE.CatmullRomCurve3(K.map((k) => k[1]), false, "centripetal", 0.4);
  const camPos = K[0][0].clone(), camLook = K[0][1].clone(); cam.position.copy(camPos); cam.lookAt(camLook);

  /* --- drag the globe on empty space --- */
  let rotY = -1.2, rotX = 0.28, vY = REDUCED ? 0 : 0.0016, vX = 0, drag = null, dragMoved = 0;
  addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("a, button, input, .xcard, .act-in, .dock, .lnav, .ticker")) return;
    if (![0, 1, 4].includes(acts.cur)) return;
    drag = { x: e.clientX, y: e.clientY }; dragMoved = 0; globeAim = null; document.body.style.userSelect = "none";
  });
  addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; dragMoved += Math.abs(dx) + Math.abs(dy); drag = { x: e.clientX, y: e.clientY }; vY = dx * 0.0042; vX = dy * 0.003; rotY += vY; rotX = clamp(rotX + vX, -0.9, 0.9); });
  addEventListener("pointerup", () => { drag = null; document.body.style.userSelect = ""; });

  /* --- resize, visibility, loop --- */
  const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); sizeBg(); };
  resize(); addEventListener("resize", resize);
  const near = (i) => clamp(1 - Math.abs(film.f - i) * 1.4, 0, 1);
  let running = false, last = performance.now(), t = 0, hudTick = 0;
  const hudCamEl = $("#hudCam");
  let lastPX = -1, lastPY = -1;
  /* pre-warm: compile every shader and draw one frame now, while the photo reel still covers the screen, so the
     moment you scroll and the film is revealed there is no compile hitch */
  // v23: every object is drawn once in the warm-up, hidden ones and ones off screen included, so its shader is
  // linked and its buffers and textures are on the GPU before you scroll. Before, the radar shards, the chart bars and
  // the labels were first drawn the moment they came into view, which on Windows (where shaders link slowly) was a
  // visible stall right as the Earth faded in.
  function warmAll() {
    const saved = [];
    scene.traverse((o) => { saved.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    try { R.compile(bgScene, bgCam); R.compile(scene, cam); R.compile(blitScene, bgCam); R.autoClear = false; R.clear(); drawBg(); R.clearDepth(); R.render(scene, cam); R.autoClear = true; }
    catch (e) { /* the first real frame will compile instead */ }
    saved.forEach(([o, v, f]) => { o.visible = v; o.frustumCulled = f; });
  }
  warmAll();
  document.body.classList.add("gl-on");   // the film is ready: the CSS gradient that stood in for it steps aside
  const start = () => { if (!running && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", start);
  const toUV = (x, y) => [((x / innerWidth) * 2 - 1) * (innerWidth / innerHeight) * 0.5, -((y / innerHeight) * 2 - 1) * 0.5];
  function frame(now) {
    if (document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    if (gov.cap && now - last < gov.cap - 2) return;
    const rawDt = (now - last) / 1000, dt = Math.min(0.05, rawDt); last = now; if (!REDUCED) t += dt;
    if (rawDt < 0.25) governor(rawDt);
    U.uTime.value = t;
    fx.shock = Math.max(0, fx.shock - dt * 1.1); fx.pulse = Math.max(0, fx.pulse - dt * 1.6);
    U.uEnergy.value = Math.max(fx.shock, fx.pulse * 0.6);
    U.uReveal.value = clamp(film.p * 1.4, 0, 1);
    // camera
    const u = film.f / (K.length - 1), tp = camCurve.getPoint(u), tl = lookCurve.getPoint(u);
    tp.x += pointer.nx * 0.28; tp.y += pointer.ny * 0.16;
    const k = 1 - Math.exp(-dt * (REDUCED ? 30 : 3.2));
    camPos.lerp(tp, k); camLook.lerp(tl, k); cam.position.copy(camPos); cam.lookAt(camLook);
    if ((hudTick = (hudTick + 1) % 8) === 0) hudCamEl.textContent = `CAM ${camPos.x.toFixed(2)} ${camPos.y.toFixed(2)} ${camPos.z.toFixed(2)}`;
    // globe: inertia, auto-spin, aim at the demo city in act 5
    if (!drag) { vY += ((REDUCED ? 0 : 0.0016) - vY) * 0.03; vX *= 0.92; }
    if (globeAim && !drag && acts.cur === 4) { rotY += Math.atan2(Math.sin(globeAim.y - rotY), Math.cos(globeAim.y - rotY)) * 0.06; rotX += (globeAim.x - rotX) * 0.06; }
    else if (!drag && shards.hover < 0) { rotY += vY; rotX += vX; }
    globe.rotation.set(rotX, rotY, 0);
    arcs.forEach((a, i) => { a.curve.getPoint((t * (0.16 + 0.2 * U.uEnergy.value) + a.s) % 1, tmpV); headPos.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); }); headPos.needsUpdate = true;
    ring.rotation.y += dt * 0.05;
    sats.forEach((s2) => { s2.a += dt * s2.sp; s2.dot.position.set(Math.cos(s2.a) * s2.r - s2.r, 0, Math.sin(s2.a) * s2.r); });
    globe.children.forEach((m) => { if (m.userData.hub) { const ph = (t * 0.8 + m.userData.o) % 1; m.scale.setScalar(1 + ph * 2.5); m.material.opacity = 1 - ph; } });
    const n1 = near(1);   // the city pulses belong to act 01, not the hero
    pulses.forEach((m) => { const ph = (t * 0.6 + m.userData.o) % 1; m.scale.setScalar(1 + ph * 3.2); m.material.opacity = (1 - ph) * 0.9 * n1; });
    beacon.visible = cityPlaced && film.f > 3.5; const bp = (t * 0.9) % 1; bRing.scale.setScalar(1 + bp * 2.2); bRing.material.opacity = 1 - bp;
    if (shards.mesh) shards.mesh.visible = (film.f > 0.35 && film.f < 1.6) || film.f > 5.5;
    if (pointer.x !== lastPX || pointer.y !== lastPY || drag) { lastPX = pointer.x; lastPY = pointer.y; hoverShards(); }
    // each chart appears as the camera arrives
    fc.visible = film.f > 1.25; fan.visible = film.f > 2.25; fr.visible = film.f > 3.25;
    setBars(Math.max(near(2), film.f > 2 ? 1 : 0));
    const d3 = film.f >= 3 ? 1 : near(3); fanLines.forEach((l, i) => l.geometry.setDrawRange(0, Math.floor(l.userData.n * clamp(d3 * 1.3 - (i / FN) * 0.3, 0, 1))));
    const d4 = film.f >= 4 ? 1 : near(4); frTube.geometry.setDrawRange(0, Math.floor(frTube.geometry.index.count * d4));
    nodes.forEach((m) => { const on = d4 > m.userData.u ? 1 : 0; m.scale.setScalar(on * (1 + 0.15 * Math.sin(t * 3)) + 0.0001); m.userData.s.material.opacity = on; });
    arrow.material.opacity = d4 > 0.9 ? 0.7 : 0; today.scale.setScalar(d4 > 0.6 ? 1 : 0.001); todayL.material.opacity = d4 > 0.6 ? 1 : 0;
    // background uniforms: scroll, mouse, decaying shock and pulse
    bgU.uScroll.value = film.p; bgU.uMouse.value.set(...toUV(pointer.x, pointer.y)); bgU.uShockAt.value.set(...toUV(fx.sx, fx.sy)); bgU.uShock.value = fx.shock; bgU.uPulse.value = fx.pulse;
    // composite: shader background first, then the 3D scene
    // the photo reel fully covers the screen at the top: skip the GPU work until it starts to fade
    // v23: nothing is drawn while the Earth is fully hidden behind the hero (its canvas is at opacity 0), and while it
    // fades in over the last photos the 3D runs at 30 fps so the two full-screen layers never fight for the same frame
    if (warm.pending) { warm.pending = false; warmAll(); lastDraw = now; drawFrame(); return; }   // the warm-up frame is never the one shown
    if (window.SS_REEL_COVER || globeFade === "0.000") return;
    if (globeFade !== "1.000" && now - lastDraw < 31) return;
    lastDraw = now; drawFrame();
  }
  let lastDraw = 0;
  start();
}
/* v22: past the hero the top bar turns solid, so sections scrolling under it never collide with the nav */
(function () {
  const nav = document.querySelector(".lnav"); if (!nav) return;
  let on = null; const tick = () => { const s = scrollY > innerHeight * 0.5; if (s !== on) { on = s; nav.classList.toggle("solid", s); } };
  addEventListener("scroll", tick, { passive: true }); tick();
})();
