/* STOCKSHOCK sign-in: the landing's GLSL background + a 3D "vault" that charges as you type, the reticle, magnets,
   cipher heading and the landing's electric sound family. Accounts live on the app server (auth.py: PBKDF2, sessions,
   reset codes, phone codes, Google/Microsoft/GitHub/Apple); with the server offline, email sign-in falls back to this browser.
   UI works with WebGL off. */
import { bgLayer } from "./fx-core.js?v=14";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const API = (window.STOCKSHOCK_API || "") + "/api";
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
const t = (k) => (window.I18N ? I18N.t(k) : k);
const P = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener("pointermove", (e) => { P.x = e.clientX; P.y = e.clientY; }, { passive: true });
const fx = { shock: 0, pulse: 0, charge: 0, open: 0, sx: innerWidth / 2, sy: innerHeight / 2 };

/* ---------------- electric sound (same family as the landing) ---------------- */
const snd = {
  ctx: null, nb: null, woke: false,
  on() { try { return localStorage.getItem("ss_sound") !== "0"; } catch (e) { return true; } },
  ac() {
    if (!this.on() || !this.woke) return null;
    if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; this.ctx = new C(); this.out = this.ctx.createGain(); this.out.gain.value = 0.7; this.out.connect(this.ctx.destination); const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b; }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx.state === "running" ? this.ctx : null;
  },
  burst(t0, dur, f, q, gain) { const c = this.ctx, s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(bp).connect(g).connect(this.out); s.start(t0, Math.random() * 0.8, dur + 0.03); },
  tick() { const c = this.ac(); if (c) this.burst(c.currentTime, 0.014, 3800 + Math.random() * 3000, 9, 0.035); },
  zap(k = 1) { const c = this.ac(); if (!c) return; const t0 = c.currentTime; for (let i = 0; i < 12; i++) this.burst(t0 + Math.random() * 0.15 * Math.random(), 0.01 + Math.random() * 0.045, 1500 + Math.random() * 7000, 2 + Math.random() * 6, 0.08 * k);
    const o = c.createOscillator(), g = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(2200, t0); o.frequency.exponentialRampToValueAtTime(120, t0 + 0.3); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.05 * k, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32); o.connect(g).connect(this.out); o.start(t0); o.stop(t0 + 0.34); },
};
["pointerdown", "keydown"].forEach((ev) => addEventListener(ev, () => { snd.woke = true; snd.ac(); }, { passive: true }));

/* ---------------- reticle, magnets, cipher heading ---------------- */
if (FINE) {
  const r = $("#reticle"), xy = $("#retXY"); const c = { x: P.x, y: P.y };
  document.body.appendChild(r); r.classList.add("on");   // it was never switched on before, which hid the cursor on this page
  document.addEventListener("pointerleave", () => r.classList.remove("on")); document.addEventListener("pointerenter", () => r.classList.add("on"));
  (function loop() { c.x += (P.x - c.x) * 0.22; c.y += (P.y - c.y) * 0.22; r.style.transform = `translate(${c.x}px, ${c.y}px)`; xy.textContent = `X ${String(Math.round(P.x)).padStart(4, "0")} · Y ${String(Math.round(P.y)).padStart(4, "0")}`; requestAnimationFrame(loop); })();
  document.addEventListener("pointerover", (e) => r.classList.toggle("hot", !!e.target.closest("a, button, input, select, label")));
  if (!REDUCED) addEventListener("pointermove", () => $$(".mag:not(.hbtn)").forEach((b) => { const q = b.getBoundingClientRect(), dx = P.x - (q.left + q.width / 2), dy = P.y - (q.top + q.height / 2); b.style.translate = Math.hypot(dx, dy) < 95 + q.width / 4 ? `${(dx * 0.22).toFixed(1)}px ${(dy * 0.22).toFixed(1)}px` : ""; }), { passive: true });
} else document.body.classList.remove("has-cur");
const GL = "0123456789ABCDEF#$%";
function decode(el) {
  if (REDUCED || !el) return;
  const nodes = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.nodeValue.trim()) nodes.push({ n: w.currentNode, t: w.currentNode.nodeValue });
  const total = nodes.reduce((a, o) => a + o.t.length, 0); let step = 0;
  clearInterval(el._iv); el._iv = setInterval(() => { step += 1.8; let off = 0; for (const o of nodes) { let s = ""; for (let i = 0; i < o.t.length; i++) s += o.t[i] === " " || off + i < step ? o.t[i] : GL[(Math.random() * GL.length) | 0]; o.n.nodeValue = s; off += o.t.length; } if (step >= total) { clearInterval(el._iv); nodes.forEach((o) => (o.n.nodeValue = o.t)); } }, 22);
}
setTimeout(() => decode($("#siH")), 350);
addEventListener("ss:lang", () => setTimeout(() => decode($("#siH")), 30));

/* ---------------- HUD: clock + real engine check ---------------- */
setInterval(() => ($("#siClock").textContent = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }) + " IST"), 1000);
{ const t0 = performance.now(); fetch(API + "/health").then((r) => r.json()).then(() => ($("#siEngine").textContent = `ENGINE · ONLINE · ${Math.round(performance.now() - t0)} MS`)).catch(() => ($("#siEngine").textContent = "ENGINE · OFFLINE (UI STILL WORKS)")); }

/* ---------------- auth (demo, on-device) ---------------- */
let mode = "in";
const next = (() => { const n = new URLSearchParams(location.search).get("next") || ""; return /^console\.html(#\/console\/[\w/-]*)?$/.test(n) ? n : "console.html#/console/overview"; })();
$$("#siTabs button").forEach((b) => b.addEventListener("click", () => {
  mode = b.dataset.m; $$("#siTabs button").forEach((x) => x.setAttribute("aria-selected", x === b)); $("#siTabs").classList.toggle("up", mode === "up");
  $("#fName").hidden = mode !== "up"; $("#siForgot").hidden = mode === "up"; $("#siGo span").dataset.i18n = mode === "up" ? "si.create" : "si.go"; $("#siGo span").textContent = t($("#siGo span").dataset.i18n);
  $("#siPass").autocomplete = mode === "up" ? "new-password" : "current-password"; $("#siErr").textContent = ""; snd.tick(); fx.pulse = 1;
}));
const accounts = () => { try { return JSON.parse(localStorage.getItem("ss_accounts") || "{}"); } catch (e) { return {}; } };
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function kdf(pass, saltHex) {
  if (!(crypto && crypto.subtle)) throw new Error("subtle");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 120000 }, key, 256));
}
const strength = (p) => Math.min(1, (p.length >= 6) * 0.3 + (p.length >= 10) * 0.2 + /[A-Z]/.test(p) * 0.15 + /\d/.test(p) * 0.15 + /[^\w]/.test(p) * 0.2);
const STR_KEYS = ["si.str0", "si.str1", "si.str2", "si.str3"];
/* every keystroke is an event the scene reacts to: a shock wave out of the card, charge on the bolt, crates sorting */
const emailOk = () => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test($("#siEmail").value.trim());
function onType(e) {
  fx.charge = Math.min(1, fx.charge + 0.09); fx.wave = 1; fx.waveFrom = e && e.target ? e.target.id : "card"; snd.tick();
  const p = $("#siPass").value, s = strength(p); fx.strength = s; fx.order = emailOk() ? 1 : 0;
  $("#siStr").style.setProperty("--s", s);
  $("#siStrL").textContent = p ? t(STR_KEYS[Math.min(3, Math.floor(s * 3.999))]) : "";
  $("#siStrL").dataset.l = Math.min(3, Math.floor(s * 3.999));
  window.dispatchEvent(new CustomEvent("ss:type"));
}
$$("#siForm input").forEach((i) => { i.addEventListener("input", onType); i.addEventListener("focus", () => { fx.focus = 1; fx.pulse = 0.8; }); i.addEventListener("blur", () => { fx.focus = 0; }); });
/* show / hide the password (the eye), and a caps-lock warning */
$("#siEye").addEventListener("click", () => {
  const i = $("#siPass"), show = i.type === "password"; i.type = show ? "text" : "password";
  $("#siEye").setAttribute("aria-pressed", String(show)); $("#siEye").dataset.i18nAria = show ? "si.hide" : "si.show"; $("#siEye").setAttribute("aria-label", t($("#siEye").dataset.i18nAria));
  i.focus({ preventScroll: true }); const L = i.value.length; try { i.setSelectionRange(L, L); } catch (e) {} snd.tick(); fx.pulse = 1;
});
["keydown", "keyup"].forEach((ev) => $("#siPass").addEventListener(ev, (e) => { if (e.getModifierState) $("#siCaps").hidden = !e.getModifierState("CapsLock"); }));
function fail(key) { $("#siErr").textContent = t(key); const c = $(".si-card"); c.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 280, easing: "cubic-bezier(.36,.07,.19,.97)" }); fx.shock = 1; fx.bad = 1; }
function grant(user, isNew = false) {
  try {
    localStorage.setItem("ss_user", JSON.stringify(user)); sessionStorage.setItem("ss_user", JSON.stringify(user));
    // first-run guide: only for an account created just now, shown once in the command centre
    if (isNew) localStorage.setItem("ss_tour_pending", user.email || "guest"); else localStorage.removeItem("ss_tour_pending");
  } catch (e) {}
  fx.open = 0.001; snd.zap(1); const ok = $("#siOk"); ok.classList.add("show"); decode(ok); $("#siVault").textContent = "100%";
  setTimeout(() => (location.href = next), REDUCED ? 200 : 1250);
}
/* server first; offline → the on-device accounts below keep the demo working */
async function post(route, body) {
  let r;
  try { r = await fetch(`${API}/${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch (e) { const x = new Error("offline"); x.offline = true; throw x; }
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 404 || r.status >= 500) { const x = new Error("offline"); x.offline = r.status === 404; throw x; }
  if (!r.ok) throw new Error(j.error || j.detail || "Something went wrong.");
  return j;
}
const KNOWN = { "Wrong email or password.": "si.err.bad", "An account with this email already exists.": "si.err.exists", "Use at least 6 characters.": "si.err.short", "Enter a valid email.": "si.err.email" };
const say = (box, msg) => { $(box).textContent = KNOWN[msg] ? t(KNOWN[msg]) : msg; const c = $(".si-card"); c.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 280, easing: "cubic-bezier(.36,.07,.19,.97)" }); fx.shock = 1; fx.bad = 1; };
const session = (j) => { try { localStorage.setItem("ss_token", j.token); } catch (e) {} grant({ name: j.user.name, email: j.user.email, provider: j.user.provider }, !!j.new); };
async function localAuth(email, pass, name) {
  const acc = accounts();
  if (mode === "up") {
    if (acc[email]) return fail("si.err.exists");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    acc[email] = { name: name || email.split("@")[0], salt, hash: await kdf(pass, salt), at: Date.now() };
    localStorage.setItem("ss_accounts", JSON.stringify(acc));
    return grant({ name: acc[email].name, email }, true);
  }
  const a = acc[email];
  if (!a || (await kdf(pass, a.salt)) !== a.hash) return fail("si.err.bad");
  grant({ name: a.name, email });
}
$("#siForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#siEmail").value.trim().toLowerCase(), pass = $("#siPass").value, name = $("#siName").value.trim();
  if (!emailOk()) return fail("si.err.email");
  if (pass.length < 6) return fail("si.err.short");
  $("#siGo").disabled = true;
  try { session(await post(mode === "up" ? "auth/signup" : "auth/login", { email, password: pass, name })); }
  catch (err) { if (err.offline) { try { await localAuth(email, pass, name); } catch (e2) { fail("si.err.bad"); } } else say("#siErr", err.message); }
  finally { $("#siGo").disabled = false; }
});
{ const g = $("#siGuest"); if (g) g.addEventListener("click", () => grant({ name: "Judge", email: null, guest: true })); }   // v22: the guest button is gone; the 1-click judge demo is the one way in for judges

/* ---------------- views inside the card: main · forgot · phone · provider ---------------- */
function view(id) {
  $$(".si-view").forEach((v) => { const on = v.id === id; v.hidden = !on; v.classList.toggle("on", on); });
  fx.pulse = 1; fx.wave = 1; snd.tick();
  const first = $(`#${id} input:not([type=hidden])`); if (first && FINE) setTimeout(() => first.focus({ preventScroll: true }), 60);
}
$$("[data-back]").forEach((b) => b.addEventListener("click", () => view("vMain")));
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#vMain").classList.contains("on")) view("vMain"); });
$$("[data-eye]").forEach((b) => b.addEventListener("click", () => { const i = $("#" + b.dataset.eye), show = i.type === "password"; i.type = show ? "text" : "password"; b.setAttribute("aria-pressed", String(show)); b.setAttribute("aria-label", t(show ? "si.hide" : "si.show")); snd.tick(); }));
const digits = (el) => el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, "").slice(0, 6); onType({ target: el }); });
digits($("#fpCode")); digits($("#phCode"));
const demoCode = (box, j) => { const d = $(box); d.hidden = !j.demo_code; d.textContent = ""; if (j.demo_code) { d.append(document.createTextNode(t("si.demo") + " ")); const b = document.createElement("b"); b.textContent = j.demo_code; d.append(b); } };

// forgot password
$("#siForgot").addEventListener("click", () => { $("#fpEmail").value = $("#siEmail").value.trim(); $("#fpStep2").hidden = true; $("#fpResend").hidden = true; $("#fpDemo").hidden = true; $("#fpErr").textContent = ""; setGo("#fpGo", "si.send"); view("vForgot"); });
const setGo = (b, k) => { const sp = $(b + " span"); sp.dataset.i18n = k; sp.textContent = t(k); };
async function fpSend() {
  const email = $("#fpEmail").value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return say("#fpErr", t("si.err.email"));
  try {
    const j = await post("auth/forgot", { email }); $("#fpErr").textContent = "";
    $("#fpSub").textContent = j.demo_code ? t("si.fp.demo") : t("si.fp.sent"); demoCode("#fpDemo", j);
    $("#fpStep2").hidden = false; $("#fpResend").hidden = false; setGo("#fpGo", "si.reset"); $("#fpCode").focus();
  } catch (err) { say("#fpErr", err.offline ? t("si.offline") : err.message); }
}
$("#fpResend").addEventListener("click", fpSend);
$("#fpForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("#fpStep2").hidden) return fpSend();
  const email = $("#fpEmail").value.trim().toLowerCase(), code = $("#fpCode").value, password = $("#fpPass").value;
  if (code.length !== 6) return say("#fpErr", t("si.err.code"));
  if (password.length < 6) return say("#fpErr", t("si.err.short"));
  try { session(await post("auth/reset", { email, code, password })); } catch (err) { say("#fpErr", err.offline ? t("si.offline") : err.message); }
});

// phone one-time code
async function phSend() {
  const phone = $("#phNum").value.replace(/[\s()-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return say("#phErr", t("si.err.phone"));
  try { const j = await post("auth/phone/start", { phone }); $("#phErr").textContent = ""; demoCode("#phDemo", j); $("#phStep2").hidden = false; $("#phResend").hidden = false; setGo("#phGo", "si.verify"); $("#phCode").focus(); }
  catch (err) { say("#phErr", err.offline ? t("si.offline") : err.message); }
}
$("#phResend").addEventListener("click", phSend);
$("#phForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("#phStep2").hidden) return phSend();
  try { session(await post("auth/phone/verify", { phone: $("#phNum").value.replace(/[\s()-]/g, ""), code: $("#phCode").value, name: $("#phName").value.trim() })); }
  catch (err) { say("#phErr", err.offline ? t("si.offline") : err.message); }
});

// social: real when the server has keys (Google Identity Services button, or the OAuth redirect), an honest demo account when not
let CFG = { providers: [] };
const LABEL = { google: "Google", microsoft: "Microsoft", github: "GitHub", apple: "Apple" };
let prov = null;
$$(".si-soc").forEach((b) => b.addEventListener("click", () => {
  const p = b.dataset.p; snd.tick(); fx.pulse = 1;
  if (p === "phone") { $("#phStep2").hidden = true; $("#phResend").hidden = true; $("#phDemo").hidden = true; $("#phErr").textContent = ""; setGo("#phGo", "si.send"); return view("vPhone"); }
  const c = (CFG.providers || []).find((x) => x.id === p);
  if (c && c.configured && !c.gis) { location.href = `${API}/auth/oauth/${p}/start`; return; }
  prov = p; $("#pvK").textContent = `ACCESS // ${LABEL[p].toUpperCase()}`;
  $("#pvH").textContent = t("si.with").replace("{p}", LABEL[p]); $("#pvSub").textContent = t("si.notcfg").replace("{p}", LABEL[p]).replace("{env}", p.toUpperCase() + "_CLIENT_ID");
  $("#pvGoL").textContent = t("si.democ").replace("{p}", LABEL[p]); $("#pvNote").textContent = t("si.demonote");
  view("vProv");
}));
$("#pvGo").addEventListener("click", () => { const nm = $("#pvName").value.trim() || `${LABEL[prov]} demo`; grant({ name: nm, email: `demo.${prov}@stockshock.local`, provider: prov + "-demo" }, true); });
fetch(`${API}/auth/config`).then((r) => (r.ok ? r.json() : Promise.reject())).then((c) => {
  // only sign-in options this server has keys for are shown (every provider button starts hidden and appears once its keys are added)
  CFG = c; (c.providers || []).forEach((p) => { const b = $(`.si-soc[data-p="${p.id}"]`); if (!b) return; b.dataset.cfg = p.configured ? "1" : "0"; b.hidden = !p.configured; });
  if (c.google_client_id) {   // the official Google button (Google Identity Services) takes the Google slot
    const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
    sc.onload = () => { try {
      google.accounts.id.initialize({ client_id: c.google_client_id, callback: async (r) => { try { session(await post("auth/google", { credential: r.credential })); } catch (err) { say("#siErr", err.message); } } });
      const box = $("#siGsi"); box.hidden = false; google.accounts.id.renderButton(box, { theme: "filled_black", size: "large", shape: "rectangular", width: Math.min(388, $(".si-card").clientWidth - 52), text: "continue_with" });
      $('.si-soc[data-p="google"]').hidden = true;
    } catch (e) { /* keep the demo button */ } };
    document.head.appendChild(sc);
  }
}).catch(() => {});
// back from an OAuth redirect: the session (or the error) rides in the URL fragment, which never reaches a server log
{ const h = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, "", location.pathname + location.search);
  if (h.get("token")) session({ token: h.get("token"), new: h.get("new") === "1", user: { name: h.get("name"), email: h.get("email"), provider: h.get("provider") } });
  else if (h.get("error")) setTimeout(() => say("#siErr", h.get("error")), 400); }

/* ---------------- drifting stock tapes (real radar picks when the engine is up, labelled sample otherwise) ---------------- */
(function tapes() {
  const fill = (rows, live) => ["#tapeL", "#tapeR"].forEach((id, k) => {
    const box = $(id); box.textContent = "";
    const mine = rows.filter((_, i) => i % 2 === k), list = mine.concat(mine);
    list.forEach((r) => { const d = document.createElement("div"); d.className = "tp " + (r.up ? "up" : "dn");
      const a = document.createElement("b"); a.textContent = r.a; const b2 = document.createElement("span"); b2.textContent = r.b; const c = document.createElement("em"); c.textContent = r.c;
      d.append(a, b2, c); box.appendChild(d); });
    const tag = document.createElement("div"); tag.className = "tp-src"; tag.textContent = live ? "LIVE RADAR" : "SAMPLE TAPE"; box.parentElement.appendChild(tag);
  });
  fetch(API + "/radar?limit=24").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
    const rows = (d.rows || []).map((x) => ({ a: x.dest.toUpperCase(), b: `${x.kind} · ${x.product}`.slice(0, 34), c: `${x.score} · +${Math.round(x.margin_pct)}%`, up: x.score >= 50 }));
    if (rows.length < 6) throw 0; fill(rows, true);
  }).catch(() => fill(["GOA|hotel · beach resort|+18%", "DUBAI|flight · DEL→DXB|+11%", "BALI|activity · surf pass|+9%", "LONDON|hotel · airport|−4%", "PARIS|activity · city pass|+7%", "SINGAPORE|hotel · business|+6%", "MALDIVES|hotel · overwater|+22%", "MANALI|activity · ski pass|−2%"].map((x) => { const [a, b, c] = x.split("|"); return { a, b, c, up: !c.startsWith("−") }; }), false));
})();

/* ---------------- 3D: the showstopper scene ----------------
   A wall of stock crates (instanced, one draw call) behind the card; the STOCKSHOCK bolt in 3D beside it.
   Cursor: crates near it lean out and an arc jumps from the bolt to the pointer.
   Typing: every key sends a shock wave across the wall; a valid email sorts the crates into tidy rows;
   password strength fills the crates and recolours the bolt; a wrong password flashes the wall red; success launches it. */
// no WebGL: the same dot-matrix Earth as the landing turns behind the card, and spins up a little on every keystroke
const noGL = async () => {
  const n = $("#no3d"); let h = null;
  try { if (window.Film2D) h = await window.Film2D($("#siGl"), { key: [0.5, 0.56, 0.5] }); } catch (e) { h = null; }
  if (h) { n.textContent = "NO WEBGL · 2D GLOBE · EVERYTHING ELSE WORKS"; document.addEventListener("input", () => h.pulse(), { passive: true }); }
  n.hidden = false;
};
import("three").then((THREE) => {
  try { film(THREE); } catch (e) { console.warn("sign-in 3D disabled:", e); noGL(); }
}, noGL);

function film(THREE) {
  const canvas = $("#siGl"), LITE = (navigator.hardwareConcurrency || 8) <= 4;
  const R = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: "high-performance" }); if (!R.getContext()) throw new Error("no WebGL");
  const DPR = Math.min(devicePixelRatio || 1, LITE ? 1 : 1.5); R.setPixelRatio(DPR); R.setClearColor(0x07060f, 1);
  const C = { volt: new THREE.Color("#ffd21f"), pink: new THREE.Color("#ff3d81"), cyan: new THREE.Color("#2ee6f0"), violet: new THREE.Color("#9d7bff"), good: new THREE.Color("#3ee8a4") };
  const U = { uTime: { value: 0 } };
  const bg = bgLayer(THREE, U, C);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100); cam.position.set(0, 0, 12);

  /* --- crate wall --- */
  const COLS = LITE ? 22 : 30, ROWS = LITE ? 12 : 16, N = COLS * ROWS, GAP = 0.82;
  const geo = new THREE.BoxGeometry(0.62, 0.62, 0.62);
  const aFill = new THREE.InstancedBufferAttribute(new Float32Array(N), 1), aGlow = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute("aFill", aFill); geo.setAttribute("aGlow", aGlow);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uBad: { value: 0 } },
    vertexShader: `attribute float aFill; attribute float aGlow; varying vec2 vUv; varying float vY, vFill, vGlow; varying vec3 vCol;
      void main(){ vUv = uv; vY = position.y / 0.62 + 0.5; vFill = aFill; vGlow = aGlow;
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uBad; varying vec2 vUv; varying float vY, vFill, vGlow; varying vec3 vCol;
      void main(){ float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float edge = smoothstep(0.07, 0.0, e);
        float fill = step(vY, vFill) * 0.16;
        vec3 col = mix(vCol, vec3(1.0, 0.24, 0.5), uBad);
        float a = edge * (0.32 + vGlow * 0.9) + fill * (0.5 + vGlow) + vGlow * 0.06;
        gl_FragColor = vec4(col * a, a); }`,
  });
  const wall = new THREE.InstancedMesh(geo, mat, N); wall.frustumCulled = false; scene.add(wall);
  const base = [], seed = [], cur = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = (c - (COLS - 1) / 2) * GAP, y = (r - (ROWS - 1) / 2) * GAP;
    base.push(new THREE.Vector3(x, y, -6 - (x * x) * 0.012));
    seed.push({ jx: (Math.random() - 0.5) * 0.5, jy: (Math.random() - 0.5) * 0.5, jz: (Math.random() - 0.5) * 2.2, rx: Math.random() * 6, ry: Math.random() * 6, ph: Math.random() * 6.28, lvl: 0.15 + Math.random() * 0.7 });
    cur.push({ z: 0, g: 0 });
    const col = [C.violet, C.cyan, C.volt, C.pink][(r * 7 + c * 3) % 4]; wall.setColorAt(r * COLS + c, col);
  }
  wall.instanceColor.needsUpdate = true;

  /* --- the 3D STOCKSHOCK bolt (logo) --- */
  const sh = new THREE.Shape(); [[19, 2], [6, 18], [14, 18], [11, 30], [26, 12], [17, 12], [19, 2]].forEach(([x, y], i) => (i ? sh.lineTo((x - 16) / 8, (16 - y) / 8) : sh.moveTo((x - 16) / 8, (16 - y) / 8)));
  const boltGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 }); boltGeo.center();
  const boltMat = new THREE.MeshBasicMaterial({ color: C.volt.clone(), transparent: true, opacity: 0.95 });
  const bolt = new THREE.Mesh(boltGeo, boltMat);
  const boltEdge = new THREE.LineSegments(new THREE.EdgesGeometry(boltGeo, 20), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.9, 1.96, 96), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  const halo2 = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.37, 96), new THREE.MeshBasicMaterial({ color: C.violet, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
  const B = new THREE.Group(); B.add(bolt, boltEdge, halo, halo2); scene.add(B);

  /* --- arc from the bolt to the cursor (rebuilt a few times a second) --- */
  const ARC_N = 28, arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ARC_N * 3), 3));
  const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })); arc.frustumCulled = false; scene.add(arc);
  const arcGlow = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0, linewidth: 2 })); arcGlow.frustumCulled = false; scene.add(arcGlow);

  /* --- dust that gathers toward the card when a field has focus --- */
  const DN = LITE ? 260 : 600, dpos = new Float32Array(DN * 3), dhome = [];
  for (let i = 0; i < DN; i++) { const v = new THREE.Vector3((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 15, -2 + Math.random() * 6); dhome.push(v); dpos.set([v.x, v.y, v.z], i * 3); }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: C.volt, size: 0.045, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(dust);

  /* card centre in world space, measured on resize only (no layout reads inside the frame loop) */
  let cardC = null; const cc = new THREE.Vector3(), zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const cardCentre = () => { const r = $(".si-card").getBoundingClientRect(); ndc.set(((r.left + r.width / 2) / innerWidth) * 2 - 1, -(((r.top + r.height / 2) / innerHeight) * 2 - 1)); ray.setFromCamera(ndc, cam); ray.ray.intersectPlane(zPlane, cc); cardC = true; };
  addEventListener("resize", () => (cardC = null)); addEventListener("scroll", () => (cardC = null), { passive: true });
  const wide = () => innerWidth > 980;
  const place = () => { B.position.set(wide() ? 5.2 : 0, wide() ? 0.2 : 4.3, wide() ? 0.5 : -3); B.scale.setScalar(wide() ? 1 : 0.7); };
  const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); bg.u.uRes.value.set(innerWidth * DPR, innerHeight * DPR); place(); };
  resize(); addEventListener("resize", resize);

  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 6.2), hit = new THREE.Vector3(), front = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.5), hitF = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), tmp = new THREE.Vector3();
  const toUV = (x, y) => [((x / innerWidth) * 2 - 1) * (innerWidth / innerHeight) * 0.5, -((y / innerHeight) * 2 - 1) * 0.5];
  fx.wave = 0; fx.order = 0; fx.focus = 0; fx.bad = 0; fx.waveR = 99; let waveC = new THREE.Vector3(), arcT = 0, last = performance.now(), T = 0, order = 0, fill = 0;
  addEventListener("ss:type", () => { fx.waveR = 0; const c = $(".si-card").getBoundingClientRect(); ndc.set(((c.left + c.width / 2) / innerWidth) * 2 - 1, -(((c.top + c.height / 2) / innerHeight) * 2 - 1)); ray.setFromCamera(ndc, cam); ray.ray.intersectPlane(plane, waveC); });
  document.addEventListener("pointerdown", (e) => { fx.sx = e.clientX; fx.sy = e.clientY; fx.shock = 0.7; fx.waveR = 0; ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); ray.ray.intersectPlane(plane, waveC); });

  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!REDUCED) T += dt; U.uTime.value = T;
    fx.shock = Math.max(0, fx.shock - dt * 1.4); fx.pulse = Math.max(0, fx.pulse - dt * 1.6); fx.charge = Math.max(0, fx.charge - dt * 0.22); fx.bad = Math.max(0, fx.bad - dt * 1.2);
    if (fx.open > 0) fx.open = Math.min(1, fx.open + dt * 1.2);
    fx.waveR += dt * (REDUCED ? 0 : 14);
    order += ((fx.order || 0) - order) * Math.min(1, dt * 3); fill += ((fx.strength || 0) - fill) * Math.min(1, dt * 4);
    const ch = $("#siCharge"); if (ch) { const v = Math.max(fx.charge, fill, fx.open); ch.style.transform = `scaleX(${v.toFixed(3)})`; if (fx.open <= 0) $("#siVault").textContent = String(Math.round(v * 100)).padStart(3, "0") + "%"; }
    // cursor → points on the wall plane and on a plane in front of the card
    ndc.set((P.x / innerWidth) * 2 - 1, -(P.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); ray.ray.intersectPlane(plane, hit); ray.ray.intersectPlane(front, hitF);
    // crates
    for (let i = 0; i < N; i++) {
      const b = base[i], s0 = seed[i], k = cur[i];
      const jit = 1 - order;   // a valid email sorts the wall into tidy rows
      const x = b.x + s0.jx * jit, y = b.y + s0.jy * jit;
      const dx = x - hit.x, dy = y - hit.y, d2 = dx * dx + dy * dy;
      const near = REDUCED ? 0 : Math.exp(-d2 / 6);                       // lean out toward the cursor
      const wd = Math.hypot(x - waveC.x, y - waveC.y), wv = REDUCED ? 0 : Math.exp(-Math.pow(wd - fx.waveR, 2) / 1.4) * Math.max(0, 1 - fx.waveR / 22);   // typing shock wave
      const zt = s0.jz * jit + near * 2.4 + wv * 1.6 + fx.open * (8 + s0.jz * 3) + (REDUCED ? 0 : Math.sin(T * 0.8 + s0.ph) * 0.12);
      k.z += (zt - k.z) * Math.min(1, dt * 6);
      k.g += (Math.min(1.6, near * 1.1 + wv * 1.4 + fx.pulse * 0.25 + fx.bad * 0.6) - k.g) * Math.min(1, dt * 8);
      e3.set((s0.rx * jit + near * 0.9 + T * 0.05 * jit) % 6.28, (s0.ry * jit + near * 0.7) % 6.28, 0); q.setFromEuler(e3);
      tmp.set(x, y, b.z + k.z); m4.compose(tmp, q, sc); wall.setMatrixAt(i, m4);
      aGlow.array[i] = k.g; aFill.array[i] = Math.min(1, s0.lvl * (0.35 + fill * 0.65) + fill * 0.4);
    }
    wall.instanceMatrix.needsUpdate = true; aGlow.needsUpdate = true; aFill.needsUpdate = true; mat.uniforms.uBad.value = fx.bad;
    // bolt: tilt toward the cursor, spin with charge, colour from password strength
    const sp = 0.35 + fx.charge * 2.5 + fx.open * 9;
    bolt.rotation.y += dt * sp * (REDUCED ? 0 : 1); boltEdge.rotation.copy(bolt.rotation);
    B.rotation.x += ((-(P.y / innerHeight - 0.5) * 0.5) - B.rotation.x) * 0.06; B.rotation.z += (((P.x / innerWidth - 0.5) * -0.3) - B.rotation.z) * 0.06;
    boltMat.color.copy(C.pink).lerp(C.volt, Math.min(1, fill * 1.5)).lerp(C.good, Math.max(0, fill - 0.75) * 4);
    const pulse = 1 + fx.pulse * 0.12 + fx.charge * 0.1 + fx.open * 1.5; bolt.scale.setScalar(pulse); boltEdge.scale.setScalar(pulse);
    halo.rotation.z += dt * (0.4 + fx.charge * 3); halo2.rotation.z -= dt * (0.25 + fx.charge * 2); halo.scale.setScalar(1 + fx.open * 4); halo2.scale.setScalar(1 + fx.open * 5);
    halo.material.opacity = 0.6 * (1 - fx.open); halo2.material.opacity = 0.4 * (1 - fx.open);
    // arc to the cursor when it is close to the bolt (or while charged)
    B.getWorldPosition(tmp); const bd = Math.hypot(hitF.x - tmp.x, hitF.y - tmp.y), want = !REDUCED && (bd < 5.5 || fx.charge > 0.5) && fx.open <= 0;
    arcT -= dt;
    if (want && arcT <= 0) {
      arcT = 0.05 + Math.random() * 0.07; const a = arcGeo.attributes.position.array, tx = bd < 5.5 ? hitF.x : tmp.x - 3 + Math.random() * 6, ty = bd < 5.5 ? hitF.y : tmp.y - 3 + Math.random() * 6;
      for (let i = 0; i < ARC_N; i++) { const u = i / (ARC_N - 1), j = Math.sin(u * Math.PI) * 0.45; a[i * 3] = tmp.x + (tx - tmp.x) * u + (Math.random() - 0.5) * j; a[i * 3 + 1] = tmp.y + (ty - tmp.y) * u + (Math.random() - 0.5) * j; a[i * 3 + 2] = tmp.z + (hitF.z - tmp.z) * u; }
      arcGeo.attributes.position.needsUpdate = true; if (Math.random() < 0.08) snd.tick();
    }
    const ao = want ? (0.55 + Math.random() * 0.45) : Math.max(0, arc.material.opacity - dt * 4); arc.material.opacity = ao; arcGlow.material.opacity = ao * 0.45;
    // dust gathers to the card while typing
    const dp = dgeo.attributes.position.array; if (!cardC) cardCentre();
    const pull = REDUCED ? 0 : fx.focus * 0.55 + fx.charge * 0.3;
    for (let i = 0; i < DN; i++) { const h = dhome[i], ang = T * 0.3 + i, tx = h.x + (cc.x + Math.cos(ang) * (2.6 + (i % 7) * 0.25) - h.x) * pull, ty = h.y + (cc.y + Math.sin(ang) * (1.9 + (i % 5) * 0.2) - h.y) * pull;
      dp[i * 3] += (tx - dp[i * 3]) * Math.min(1, dt * 2.2); dp[i * 3 + 1] += (ty - dp[i * 3 + 1] + (REDUCED ? 0 : Math.sin(T + i) * 0.002)) * Math.min(1, dt * 2.2); }
    dgeo.attributes.position.needsUpdate = true;
    cam.position.z = 12 - fx.open * 6; cam.position.x += ((P.x / innerWidth - 0.5) * 0.8 - cam.position.x) * 0.04; cam.position.y += ((0.5 - P.y / innerHeight) * 0.5 - cam.position.y) * 0.04; cam.lookAt(0, 0, -2);
    const bu = bg.u; bu.uMouse.value.set(...toUV(P.x, P.y)); bu.uShockAt.value.set(...toUV(fx.sx, fx.sy)); bu.uShock.value = Math.max(fx.shock, fx.open, fx.bad * 0.6); bu.uPulse.value = Math.max(fx.pulse, fx.charge * 0.6);
    R.autoClear = false; R.clear(); R.render(bg.scene, bg.cam); R.clearDepth(); R.render(scene, cam); R.autoClear = true;
  }
  requestAnimationFrame(frame);
}

/* v16 · 1-click judge demo: an on-device demo account (labelled as such), then the guided tour in the command centre.
   signin.html?demo=1 (the landing's judge button) presses it for you. */
// a real server session on the shared demo account (so bookings reach the ledger); offline, the on-device demo as before
const judge = async () => {
  try { localStorage.removeItem("ss_tour_seen:judge@stockshock.demo"); } catch (e) {}
  try { const j = await post("auth/demo", {}); return session({ ...j, new: true }); } catch (e) { /* offline or limited */ }
  grant({ name: "Judge demo", email: "judge@stockshock.demo", provider: "demo" }, true);
};
$("#siJudge").addEventListener("click", judge);
if (/[?&]demo=1\b/.test(location.search)) setTimeout(judge, REDUCED ? 0 : 450);
