/* STOCKSHOCK command centre — a film behind the work, similar to the landing but its own:
   same GLSL background and Earth, the camera moves per module the way the landing moves per act, but NO sparks
   (signal rings and data packets instead) and a calm tonal sound (console-sound.js) instead of electricity. Additive only: app state is never touched, and if WebGL
   is unavailable the console keeps its 2D particle field and everything else still runs. */
import { bgLayer, buildEarth } from "./fx-core.js?v=11";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const API = (window.STOCKSHOCK_API || "") + "/api";
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
const LITE = (navigator.hardwareConcurrency || 8) <= 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MODS = ["overview", "radar", "portfolio", "flights", "hotels", "experiences", "orders", "lab", "ledger", "live"];
const modNow = () => { const m = (location.hash.match(/console\/(\w+)/) || [])[1]; return MODS.includes(m) ? m : "overview"; };
const P = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };
addEventListener("pointermove", (e) => { P.x = e.clientX; P.y = e.clientY; P.nx = e.clientX / innerWidth * 2 - 1; P.ny = -(e.clientY / innerHeight * 2 - 1); }, { passive: true });
const fx = { shock: 0, pulse: 0, sx: innerWidth / 2, sy: innerHeight / 2 };
const bump = (k, x = P.x, y = P.y) => { fx[k] = 1; if (k === "shock") { fx.sx = x; fx.sy = y; } };
window.SS_FX = true;   // tells polish.js that sparks and sound for bookings are handled here
if (LITE) document.body.classList.add("lite");

const bus = new EventTarget();
const NOOP = { tick() {}, chime() {}, book() {}, module() {} };
const snd = { crackle: (k) => (window.SS_SND || NOOP).tick(k), zap: (k) => (window.SS_SND || NOOP).chime(k), humTo() {} };
/* signal rings + a travelling data packet: the console's motion vocabulary (the landing has sparks; this does not) */
function rings(x, y, cls = "", n = 2) { if (REDUCED) return; for (let i = 0; i < n; i++) setTimeout(() => { const r = document.createElement("i"); r.className = "sig-ring " + cls; r.style.left = x + "px"; r.style.top = y + "px"; document.body.appendChild(r); setTimeout(() => r.remove(), 950); }, i * 140); }
function packet(from, to, done) {
  if (REDUCED) { done && done(); return; }
  const p = document.createElement("i"); p.className = "packet"; p.style.transform = `translate(${from[0]}px, ${from[1]}px) rotate(45deg)`; document.body.appendChild(p);
  requestAnimationFrame(() => requestAnimationFrame(() => { p.style.transform = `translate(${to[0]}px, ${to[1]}px) rotate(225deg) scale(.6)`; p.style.opacity = "0"; }));
  setTimeout(() => { p.remove(); done && done(); }, 640);
}
addEventListener("ss:fx", (e) => { const d = e.detail || {}; bump(d.kind || "pulse", d.x, d.y); });

/* ---------------------------------------------------------------- HUD readouts (module act, camera, city) */
const hud = { act: $("#hudAct"), cam: $("#hudCam"), geo: $("#hudGeo"), prog: $("#vrail") };
function hudModule() { const i = MODS.indexOf(modNow()); if (hud.act) hud.act.textContent = `MODULE ${String(i + 1).padStart(2, "0")} // ${modNow().toUpperCase()}`; }

/* ---------------------------------------------------------------- the rail wire: a spark travels to the module you open */
let lastMod = null;
function railSpark() {
  const now = modNow(); hudModule();
  const b = $(`.rail nav a[data-mod="${now}"]`); if (!b || now === lastMod) { lastMod = now; return; }
  lastMod = now;
  const rb = b.getBoundingClientRect(); b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit");
  rings(rb.left + rb.width / 2, rb.top + rb.height / 2, "v", 2); bump("pulse", rb.left + rb.width / 2, rb.top + rb.height / 2);
}
addEventListener("hashchange", () => setTimeout(railSpark, 30));
setTimeout(railSpark, 400);

/* ---------------------------------------------------------------- bookings: a spark flies from the button to the cart */
let lastBtn = null;
document.addEventListener("pointerdown", (e) => { const b = e.target.closest(".bk, #bookAll, #pfBookAll, #bookWeek, .btn"); if (b) { const r = b.getBoundingClientRect(); lastBtn = [r.left + r.width / 2, r.top + r.height / 2]; } }, true);
{
  const count = $("#cartCount"), cart = $(".cart");
  if (count && cart) {
    let prev = +count.textContent || 0;
    new MutationObserver(() => {
      const n = +count.textContent || 0;
      if (n > prev) {
        const r = cart.getBoundingClientRect(), to = [r.left + r.width / 2, r.top + r.height / 2], from = lastBtn || [innerWidth / 2, innerHeight / 2];
        packet(from, to, () => { cart.classList.remove("bump"); void cart.offsetWidth; cart.classList.add("bump"); (window.SS_SND || NOOP).book(); rings(to[0], to[1], "", 2); bump("shock", to[0], to[1]); });
      }
      prev = n;
    }).observe(count, { childList: true, characterData: true, subtree: true });
  }
}

/* ---------------------------------------------------------------- reveal on scroll: cards rise in, corners draw, headings decode */
const GL = "0123456789ABCDEF#$%";
function decode(el) {
  if (!el || REDUCED || el._iv) return;
  let t = el.textContent, step = 0; const write = (v) => { el._last = v; el.textContent = v; };
  el._iv = setInterval(() => {
    if (el.textContent !== el._last && el._last != null && el.textContent !== t) { t = el.textContent; step = 0; }
    step += 1.8;
    if (step >= t.length) { clearInterval(el._iv); el._iv = null; write(t); return; }
    write([...t].map((c, i) => (c === " " || i < step ? c : GL[(Math.random() * GL.length) | 0])).join(""));
  }, 22);
}
if (!REDUCED) {
  document.body.classList.add("fx-reveal");
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const t = e.target; t.classList.add("vis"); io.unobserve(t);
    $$(".card-head h4, h3, h4", t).slice(0, 2).forEach((h) => { if (h.children.length === 0) decode(h); });
  }), { threshold: 0.12 });
  const watch = (root) => $$(".card, .kpi, .launch, .mission, .ov-head, .rk", root).forEach((c) => { if (!c._io) { c._io = 1; io.observe(c); } });
  watch(document);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches && n.matches(".card, .kpi, .launch, .rk")) watch(n.parentNode || document); else watch(n); } }))).observe($("#stage"), { childList: true, subtree: true });
  // when a view opens, its cards replay their entrance
  $$(".view").forEach((v) => new MutationObserver(() => { if (v.classList.contains("on")) $$(".card, .kpi, .launch, .mission, .ov-head", v).forEach((c) => { c.classList.remove("vis"); c._io = 0; }); watch(v); }).observe(v, { attributes: true, attributeFilter: ["class"] }));
}

/* ---------------------------------------------------------------- magnetic buttons, like the landing */
if (FINE && !REDUCED) addEventListener("pointermove", () => {
  $$(".view.on .btn, .rail nav a, .cart").forEach((b) => {
    if (b.classList.contains("holding")) return;
    const r = b.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
    const dx = P.x - (r.left + r.width / 2), dy = P.y - (r.top + r.height / 2), pull = b.closest(".rail") ? 0.12 : 0.22;
    b.style.translate = Math.hypot(dx, dy) < 95 + Math.max(r.width, r.height) / 2 ? `${(dx * pull).toFixed(1)}px ${(dy * pull).toFixed(1)}px` : "";
  });
}, { passive: true });

/* ---------------------------------------------------------------- scroll: progress rail + a soft crackle on fast scrolls */
let lastY = scrollY, lastT = performance.now();
addEventListener("scroll", () => {
  const H = document.documentElement.scrollHeight - innerHeight; if (hud.prog) hud.prog.style.transform = `scaleY(${H > 0 ? clamp(scrollY / H, 0, 1) : 0})`;
  const now = performance.now(), v = Math.abs(scrollY - lastY) / Math.max(1, now - lastT) * 1000; lastY = scrollY; lastT = now;
  void v;
}, { passive: true });

/* ---------------------------------------------------------------- data the 3D shows: current plan city, flight route, radar shards */
const seen = { plan: {}, radar: null, cat: null };
{
  const f0 = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "", p = f0(input, init);
    if (/\/api\/plan\?/.test(url)) p.then((r) => r.ok && r.clone().json().then((d) => { const k = new URL(url, location.href).searchParams.get("kinds") || ""; seen.plan[k] = d; bus.dispatchEvent(new Event("plan")); }).catch(() => {})).catch(() => {});
    return p;
  };
}
/* ================================================================ the 3D film */
const landImg = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = "data/land.png"; });
import("three").then(async (THREE) => {
  try { await film(THREE); document.body.classList.add("gl-on"); }
  catch (e) { console.warn("console 3D disabled:", e); const n = $("#no3d"); if (n) n.hidden = false; }
}, () => { const n = $("#no3d"); if (n) n.hidden = false; });

async function film(THREE) {
  const canvas = $("#fxgl");
  const R = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: "high-performance" });
  if (!R.getContext()) throw new Error("no WebGL");
  const DPR = Math.min(devicePixelRatio || 1, LITE ? 1 : 1.5);
  R.setPixelRatio(DPR); R.setClearColor(0x07060f, 1);
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x07060f, 0.03);
  const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
  const C = { volt: new THREE.Color("#ffd21f"), pink: new THREE.Color("#ff3d81"), cyan: new THREE.Color("#2ee6f0"), violet: new THREE.Color("#9d7bff") };
  const U = { uTime: { value: 0 }, uEnergy: { value: 0 } };
  const bg = bgLayer(THREE, U, C);
  const [top, img] = await Promise.all([fetch("data/top.json").then((r) => r.json()).catch(() => []), landImg]);
  const earth = buildEarth(THREE, { U, C, DPR, LITE, landImg: img, top });
  scene.add(earth.root);
  // star dust
  {
    const n = LITE ? 400 : 1000, pos = [], col = [], seed = [];
    for (let i = 0; i < n; i++) { pos.push((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 34, -Math.random() * 40 + 6); const c = [C.violet, C.cyan, C.volt, C.pink][i % 4]; col.push(c.r, c.g, c.b); seed.push(Math.random()); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 1));
    scene.add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uS: { value: 4 * DPR } },
      vertexShader: `attribute vec3 color; attribute float seed; uniform float uTime, uS; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vC = color; vA = 0.4 + 0.6 * sin(uTime * 1.5 + seed * 40.0); gl_PointSize = uS * (6.0 / -mv.z); }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vC, smoothstep(0.5, 0.0, r) * vA); }` })));
  }
  // Radar shards from the live engine
  Promise.all([fetch(API + "/radar?limit=25").then((r) => r.json()), fetch(API + "/catalog").then((r) => r.json())])
    .then(([rd, cat]) => earth.setShards(rd.rows, Object.fromEntries(cat.destinations.map((d) => [d.id, d])))).catch(() => {});
  // follow the city of the module you are in; flights also draw the live route
  const KIND = { flights: "flight", hotels: "hotel", experiences: "activity,transfer" };
  const follow = () => {
    const m = modNow(), d = seen.plan[KIND[m]];
    if (!d || !KIND[m]) { earth.clearRoute(); return; }
    const dd = d.destination; earth.focus(dd.lat, dd.lon);
    if (m === "flights" && dd.hub_lat != null) earth.route(dd.hub_lat, dd.hub_lon, dd.lat, dd.lon); else earth.clearRoute();
    if (hud.geo) hud.geo.textContent = `${Math.abs(dd.lat).toFixed(2)}${dd.lat >= 0 ? "N" : "S"} ${Math.abs(dd.lon).toFixed(2)}${dd.lon >= 0 ? "E" : "W"} · ${dd.airport || ""}`;
  };
  bus.addEventListener("plan", follow); addEventListener("hashchange", () => setTimeout(follow, 50));

  // one camera keyframe per module, like one per act on the landing; the Earth sits to the right of the work
  const K = {
    overview: [[-3.0, 0.5, 8.6], [-3.0, 0.0, 0]], radar: [[-2.3, 1.7, 6.4], [-2.3, 0.3, 0]], portfolio: [[-4.6, 3.6, 11.0], [-3.8, -0.4, 0]],
    flights: [[-2.6, 1.0, 6.9], [-2.6, 0.25, 0]], hotels: [[-2.1, 0.45, 5.9], [-2.1, 0.05, 0]], experiences: [[-2.4, -0.3, 6.3], [-2.4, 0.1, 0]], orders: [[-5.2, 1.4, 12.5], [-5.2, 0.0, 0]],
    lab: [[-3.4, -1.6, 7.6], [-3.0, 0.2, 0]], ledger: [[-6.0, 2.6, 13.5], [-5.4, -0.6, 0]], live: [[-2.2, 2.4, 5.6], [-2.2, 0.4, 0]],
  };
  const V = (a) => new THREE.Vector3(...a);
  const camPos = V(K.overview[0]), camLook = V(K.overview[1]); cam.position.copy(camPos); cam.lookAt(camLook);
  let rotY = -1.2, rotX = 0.28;
  addEventListener("hashchange", () => { bump("pulse"); });
  const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); bg.u.uRes.value.set(innerWidth * DPR, innerHeight * DPR); };
  resize(); addEventListener("resize", resize);
  const toUV = (x, y) => [((x / innerWidth) * 2 - 1) * (innerWidth / innerHeight) * 0.5, -((y / innerHeight) * 2 - 1) * 0.5];
  let last = performance.now(), t = 0, running = false;
  const start = () => { if (!running && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", start);
  function frame(now) {
    if (document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!REDUCED) t += dt;
    U.uTime.value = t;
    fx.shock = Math.max(0, fx.shock - dt * 1.1); fx.pulse = Math.max(0, fx.pulse - dt * 1.6);
    U.uEnergy.value = Math.max(fx.shock * 0.8, fx.pulse * 0.6);
    // camera: module keyframe + scroll dolly + pointer parallax
    const k = K[modNow()], sc = Math.min(1, scrollY / 1400);
    const tp = V(k[0]).add(new THREE.Vector3(P.nx * 0.3, P.ny * 0.18 - sc * 1.2, sc * 1.8)), tl = V(k[1]).add(new THREE.Vector3(0, -sc * 0.8, 0));
    const e = 1 - Math.exp(-dt * (REDUCED ? 30 : 2.6));
    camPos.lerp(tp, e); camLook.lerp(tl, e); cam.position.copy(camPos); cam.lookAt(camLook);
    if (hud.cam) hud.cam.textContent = `CAM ${camPos.x.toFixed(2)} ${camPos.y.toFixed(2)} ${camPos.z.toFixed(2)}`;
    // globe: spin, or turn the current city to face us
    if (earth.aim && KIND[modNow()]) { rotY += Math.atan2(Math.sin(earth.aim.y - rotY), Math.cos(earth.aim.y - rotY)) * 0.05; rotX += (earth.aim.x - rotX) * 0.05; }
    else { rotY += REDUCED ? 0 : dt * 0.09 + sc * 0.0; rotX += (0.28 - rotX) * 0.02; }
    earth.globe.rotation.set(rotX, rotY + scrollY * 0.0009, 0);
    earth.update(t, dt, U.uEnergy.value);
    const b = bg.u; b.uScroll.value = scrollY / 3000; b.uMouse.value.set(...toUV(P.x, P.y)); b.uShockAt.value.set(...toUV(fx.sx, fx.sy)); b.uShock.value = fx.shock; b.uPulse.value = fx.pulse;
    R.autoClear = false; R.clear(); R.render(bg.scene, bg.cam); R.clearDepth(); R.render(scene, cam); R.autoClear = true;
  }
  start();
}
