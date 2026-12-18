/* STOCKSHOCK · REEL (v12) — a 15-second ad at the top of the landing, built on the camera-tour pattern.
   The tour is DATA: an ordered list of shots, each with an image, an absolute Ken Burns move {x, y, zoom} → {x, y, zoom},
   a duration, an easing, a transition (bolt tear / camera glide / dolly push / fade) and one ad word. One pure sampler
   (sampleMove) drives every frame; one rAF loop plays it; the medium adapter (applyState) only sets a GPU transform.
   Act 1 (first visit this tab): fast cuts with kinetic words → the end card writes "STOCKSHOCK" stroke by stroke
   while a bolt strikes it → the hero copy rises in. Afterwards the photos keep cycling behind the hero.
   Click / key / scroll skips. Scrolling fades the reel and the 3D film takes over (pre-warmed, so no hitch).
   Photos: frontend/reel/NN.jpg (others/fetch_reel_photos.py) → Wikimedia Commons (2560 px) → a drawn storm.
   Images are decoded off the main thread (img.decode) before they appear, so cuts never stutter.
   prefers-reduced-motion: no motion, no flash, no ad — the hero shows over a still photo with slow crossfades. */
(function () {
  const root = document.getElementById("reel"); if (!root) return;
  // the reel covers the screen from the first paint (CSS), so the 3D film never flashes before the ad;
  // if the page was opened already scrolled down, uncover at once
  window.SS_REEL_COVER = scrollY < innerHeight * 0.1;
  if (!window.SS_REEL_COVER) root.style.opacity = 0;
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const t = (k, v) => (window.I18N ? I18N.t(k, v) : k);
  const D = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const COMMONS = "https://commons.wikimedia.org/wiki/";

  /* ------------------------------------------------------------ the tour, as data ------------------------------------------------------------ */
  // photo: exact Wikimedia Commons file name · lic: licence as stated on its Commons page · dest: catalog city for the live caption
  // storm: lightning frames — the AD uses them for the shock; the WEBSITE loop behind the hero never shows them (experiences only)
  // src: a photo bundled with the app (always local, never fetched from Commons)
  const PHOTOS = [
    { file: "Lightning_in_Dallas_2015.jpg", lic: "Public domain", storm: true },
    { file: "Airbus_A220_on_final_approach_to_Runway_27_at_Boston_during_sunset.jpg", lic: "CC BY 4.0", dest: "london", kind: "flight" },
    { file: "İstanbul_Havalimanı_Airport_2019_16.jpg", lic: "CC BY-SA 3.0 DE · Arne Müseler", dest: "dubai", kind: "flight" },
    { file: "Departures_board_at_Miami_Airport_in_Florida,_US.jpg", lic: "CC BY-SA 2.0", dest: "singapore", kind: "flight" },
    { file: "Diamonds_Thudufushi_Beach_and_Water_Villas,_May_2017_-08.jpg", lic: "CC BY-SA 4.0 · Martin Falbisoner", dest: "maldives", kind: "hotel" },
    { src: "reel/dubai.jpg", title: "Dubai · Sheikh Zayed Road at blue hour", lic: "team photo", dest: "dubai", kind: "hotel" },
    { file: "Lightning_striking_the_Eiffel_Tower_-_NOAA.jpg", lic: "Public domain · NOAA", dest: "paris", kind: "activity", storm: true },
    { file: "İstanbul_Yeni_Havalimanı_airport_Dec_2019.jpg", lic: "CC BY-SA 4.0", dest: "london", kind: "flight" },
    { file: "Palolem_sunset.jpg", lic: "see Commons page", dest: "goa", kind: "hotel" },
    { file: "Diamonds_Thudufushi_Beach_and_Water_Villas,_May_2017_-03.jpg", lic: "CC BY-SA 4.0 · Martin Falbisoner", dest: "maldives", kind: "hotel" },
    { file: "Canopy_bed_of_Amantaka_Suite_in_Amantaka_luxury_Resort_&_Hotel_in_Luang_Prabang_Laos.jpg", lic: "see Commons page", dest: "bali", kind: "hotel" },
    { file: "Port_and_lighthouse_overnight_storm_with_lightning_in_Port-la-Nouvelle.jpg", lic: "see Commons page", storm: true },
    { file: "Sheet_Lightning_over_Mt_Wellington.jpg", lic: "CC BY-SA · JJ Harrison", storm: true },
    // experiences (website loop): balloon flight at dawn, the balloons over the valley, a reef dive
    { file: "Cappadocia_Balloon_Inflating_Wikimedia_Commons.JPG", lic: "CC BY-SA 3.0 · Benh Lieu Song", kind: "activity" },
    { file: "Cappadocia_Aerial_View_Landscape.jpg", lic: "see Commons page", kind: "activity" },
    { file: "Coral_Reef.jpg", lic: "Public domain · US FWS", dest: "maldives", kind: "activity" },
  ];
  // a state is ABSOLUTE: focal offset x/y (% of the frame) + zoom. Never derived from the live view → seekable, repeatable.
  const S = (x, y, zoom) => ({ x, y, zoom });
  // the ad: 12 fast shots (≈1.05 s each) with one word per cut, then the end card on the storm
  // cut grid locked to the soundtrack: 2 beats per cut at 112 BPM (≈1.07 s); a 3-beat stat slam; then the end card
  const BT = (window.SS_ADSOUND && SS_ADSOUND.BEAT) || 60 / 112, B2 = BT * 2;
  // v15: calmer and longer (~27 s), smooth like a guided camera tour — every photo gets 4 beats (≈2.1 s): a ~1 s glide in,
  // then it HOLDS with a gentle drift before the next one glides over it; Ken Burns moves are small (never a fast zoom away)
  const B4 = BT * 4;
  const AD = [
    { p: 0, from: S(0, 2, 1.14), to: S(0, -1, 1.08), dur: B4, tr: "cut", word: "ad.w1" },
    { p: 1, from: S(-2, 0, 1.06), to: S(1.5, -0.5, 1.12), dur: B4, tr: "bolt", word: "ad.w2" },
    { p: 2, from: S(1.5, 1, 1.12), to: S(-1, -0.5, 1.06), dur: B4, tr: "glide", word: "ad.w3" },
    { p: 3, from: S(0, 0, 1.05), to: S(0, 0, 1.11), dur: B4, tr: "dolly", word: "ad.w4" },
    { p: 4, from: S(-2, 1, 1.06), to: S(2, 0, 1.11), dur: B4, tr: "glide", word: "ad.w5" },
    { p: 5, from: S(1.5, -1, 1.12), to: S(-1, 0.5, 1.06), dur: B4, tr: "dolly", word: "ad.w6" },
    { p: 6, from: S(0, 2.5, 1.14), to: S(0, -1.5, 1.08), dur: B4, tr: "bolt", word: "ad.w7" },
    { p: 7, from: S(-1.5, 0, 1.06), to: S(1.5, 0, 1.1), dur: B4, tr: "glide", word: ["ad.w8", "ad.w9"] },
    { p: 10, from: S(1, 0, 1.1), to: S(-1, 0, 1.05), dur: B4, tr: "dolly", word: "ad.w10" },
    { p: 11, from: S(0, -1.5, 1.05), to: S(0, 1, 1.1), dur: B4, tr: "bolt", word: "ad.w11" },
    { p: 9, from: S(-1, 0, 1.06), to: S(1, 0, 1.12), dur: BT * 3, tr: "glide", stats: true },
    { p: 12, from: S(0, 0, 1.16), to: S(0, 0, 1.06), dur: 4.4, tr: "dolly", end: true },
  ];
  const AD_TO_END = AD.slice(0, -1).reduce((a, x) => a + x.dur, 0);
  // after the ad (and on every later visit): experiences only, slow drifts, long glides — like a guided tour, never a slideshow
  const LOOP_ORDER = [5, 13, 1, 4, 14, 2, 8, 15, 3, 10, 7, 9];
  const LOOP = LOOP_ORDER.map((i, k) => ({ p: i, from: S(((k * 37) % 5) - 2, ((k * 23) % 3) - 1, 1.08 + (k % 3) * 0.02), to: S(((k * 53) % 5) - 2, ((k * 29) % 3) - 1, 1.04 + (k % 2) * 0.03), dur: 5.6, tr: ["glide", "dolly", "glide", "fade"][k % 4] }));
  const TR_SEC = { bolt: 0.8, glide: 1.05, dolly: 1.1, cut: 0, fade: 1.4 };
  let glideDir = 1;

  /* ------------------------------------------------------------ the sampler (cubic in-out, per camera-tour) ------------------------------------------------------------ */
  const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const lerp = (a, b, e) => a + (b - a) * e;
  const sampleMove = (move, p) => { const e = ease(Math.min(1, Math.max(0, p))); return { x: lerp(move.from.x, move.to.x, e), y: lerp(move.from.y, move.to.y, e), zoom: lerp(move.from.zoom, move.to.zoom, e) }; };
  // medium adapter: a narrated photo sequence → a GPU transform on the image layer
  const applyState = (layer, st, px = 0, py = 0) => { const v = `translate3d(${(st.x + px).toFixed(3)}%, ${(st.y + py).toFixed(3)}%, 0) scale(${st.zoom.toFixed(4)})`; layer.im.style.transform = v; if (layer.canvas) layer.canvas.style.transform = v; };

  /* ------------------------------------------------------------ DOM ------------------------------------------------------------ */
  const stage = root.querySelector(".reel-stage"), cv = root.querySelector(".reel-bolt"), g = cv.getContext("2d"), flash = root.querySelector(".reel-flash"), glow = root.querySelector(".reel-glow");
  const word = D("reelWord"), endCard = D("reelEnd"), credit = D("reelCredit"), live = D("reelLive"), skipB = D("reelSkip"), sndB = D("reelSnd"), stats = D("reelStats");
  const SND = window.SS_ADSOUND || null; let adT0 = 0;
  /* film grain: one small noise tile made once, shifted by CSS steps (compositor-only) */
  (function grain() { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), im = x.createImageData(128, 128); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 22; } x.putImageData(im, 0, 0); const gr = root.querySelector(".reel-grain"); if (gr) gr.style.backgroundImage = `url(${c.toDataURL()})`; })();
  const layers = [0, 1].map(() => { const d = el("div", "reel-slide"); const im = el("img"); im.alt = ""; im.decoding = "async"; im.draggable = false; d.appendChild(im); stage.appendChild(d); return { d, im, idx: -1 }; });
  let front = 0, mode = "ad", stopped = false, visible = true, radar = {};
  const P = { x: innerWidth / 2, y: innerHeight / 2, sx: 0, sy: 0 };

  /* ------------------------------------------------------------ photos: local → Commons (2560 px) → drawn storm; decoded off-thread ------------------------------------------------------------ */
  const remote = (f) => `${COMMONS}Special:FilePath/${encodeURIComponent(f)}?width=${Math.min(2560, Math.max(1600, Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2) / 160) * 160))}`;
  const local = (i) => `reel/${String(i + 1).padStart(2, "0")}.jpg`;
  const hasLocal = fetch("reel/CREDITS.md", { method: "HEAD", cache: "no-store" }).then((r) => r.ok).catch(() => false);
  const cache = new Map();   // photo index → Promise<{src}|null>, so each image is fetched + decoded once
  function want(i) {
    if (cache.has(i)) return cache.get(i);
    const pr = hasLocal.then((L) => new Promise((res) => {
      const ph = PHOTOS[i], tries = ph.src ? [ph.src] : L ? [local(i), remote(ph.file)] : [remote(ph.file)]; let k = 0;
      const im = new Image(); im.decoding = "async";
      const next = () => { if (k >= tries.length) return res(null); im.src = tries[k++]; im.decode().then(() => res({ src: im.src }), next); };
      next();
    }));
    cache.set(i, pr); return pr;
  }
  function paintStorm(layer, i) {
    let c = layer.d.querySelector("canvas"); if (!c) { c = el("canvas"); layer.d.appendChild(c); }
    const w = (c.width = 1280), h = (c.height = 720), x = c.getContext("2d"), hue = [265, 200, 330, 45, 280, 210, 20, 300, 190, 240, 15, 260, 200][i % 13];
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, `hsl(${hue},55%,9%)`); gr.addColorStop(0.65, `hsl(${hue},45%,18%)`); gr.addColorStop(1, "#07060f"); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h * 0.5, 80 + Math.random() * 220, 20 + Math.random() * 60, 0, 0, 7); x.fill(); }
    x.fillStyle = "#05040c"; x.beginPath(); x.moveTo(0, h); for (let X = 0; X <= w; X += 24) x.lineTo(X, h - 50 - Math.abs(Math.sin(X * 0.03 + i)) * 70 - (Math.random() < 0.15 ? 80 : 0)); x.lineTo(w, h); x.fill();
    if (!PHOTOS[i].storm) { const sun = x.createRadialGradient(w * 0.7, h * 0.62, 10, w * 0.7, h * 0.62, 320); sun.addColorStop(0, "rgba(255,190,90,.55)"); sun.addColorStop(1, "rgba(255,190,90,0)"); x.fillStyle = sun; x.fillRect(0, 0, w, h); return c; }   // offline + no photo: a calm dusk, no lightning outside the ad
    x.strokeStyle = "rgba(255,240,180,.9)"; x.lineWidth = 2.4; x.shadowColor = "#ffd21f"; x.shadowBlur = 16; x.beginPath(); let px = w * (0.3 + Math.random() * 0.4), py = 0; x.moveTo(px, py); while (py < h * 0.7) { px += (Math.random() - 0.5) * 60; py += 22 + Math.random() * 26; x.lineTo(px, py); } x.stroke();
    return c;
  }
  async function put(layer, i) {
    const r = await want(i);
    const c = layer.d.querySelector("canvas");
    if (r) { layer.im.src = r.src; layer.im.style.display = ""; if (c) c.style.display = "none"; }
    else { layer.im.removeAttribute("src"); layer.im.style.display = "none"; const cc = c || paintStorm(layer, i); cc.style.display = ""; layer.im = layer.d.querySelector("img"); layer.canvas = cc; }
    layer.idx = i;
  }

  /* ------------------------------------------------------------ live radar for the captions ------------------------------------------------------------ */
  fetch(API + "/radar?limit=40").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
    (d.rows || []).forEach((r) => { const k = r.dest_id + ":" + r.kind; if (!radar[k] || radar[k].score < r.score) radar[k] = r; if (!radar[r.dest_id] || radar[r.dest_id].score < r.score) radar[r.dest_id] = r; });
  }).catch(() => {});
  function captions(i) {
    const ph = PHOTOS[i];
    credit.textContent = "";
    if (ph.src) credit.appendChild(el("span", null, `📷 ${ph.title} · ${ph.lic}`));
    else { const a = el("a", null, `📷 ${ph.file.replace(/_/g, " ").replace(/\.jpe?g$/i, "")} · ${ph.lic} · Wikimedia Commons`); a.href = COMMONS + "File:" + encodeURIComponent(ph.file); a.target = "_blank"; a.rel = "noopener"; credit.appendChild(a); }
    const r = ph.dest && (radar[ph.dest + ":" + ph.kind] || radar[ph.dest]);
    live.textContent = r ? `RADAR · ${r.dest.toUpperCase()} · ${r.product.toUpperCase()} · SCORE ${r.score} · MARGIN ${Math.round(r.margin_pct)}%` : "";
    live.hidden = !r || mode === "ad";
  }

  /* ------------------------------------------------------------ lightning ------------------------------------------------------------ */
  const W = () => cv.clientWidth, H = () => cv.clientHeight;
  function sizeCv() { const d = Math.min(devicePixelRatio || 1, 1.5); cv.width = Math.max(1, W() * d); cv.height = Math.max(1, H() * d); g.setTransform(d, 0, 0, d, 0, 0); }
  addEventListener("resize", sizeCv); sizeCv();
  function boltPath(x0, y1 = H() + 10) { const pts = [[x0, -10]]; let x = x0, y = -10; while (y < y1) { y += H() / 26; x += (Math.random() - 0.5) * W() * 0.06; pts.push([x, y]); } return pts; }
  function branch(from, n) { const out = [from.slice()]; let [x, y] = from; const dir = Math.random() < 0.5 ? -1 : 1; for (let k = 0; k < n; k++) { x += dir * (10 + Math.random() * 40); y += 12 + Math.random() * 26; out.push([x, y]); } return out; }
  function stroke(pts, w, col, blur) { g.strokeStyle = col; g.lineWidth = w; g.shadowColor = col; g.shadowBlur = blur; g.lineJoin = "round"; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  function drawBolt(b, a) { g.clearRect(0, 0, W(), H()); if (!b || a <= 0) return; g.globalAlpha = a; stroke(b.path, 9, "rgba(46,230,240,.35)", 30); stroke(b.path, 3.2, "#fff6cf", 18); stroke(b.path, 1.3, "#ffffff", 4); b.br.forEach((x) => { stroke(x, 2, "rgba(255,210,31,.8)", 12); stroke(x, 0.8, "#fff", 2); }); g.globalAlpha = 1; g.shadowBlur = 0; }
  const tear = (path, w) => `polygon(${path.map(([x, y]) => `${(x - w).toFixed(1)}px ${y.toFixed(1)}px`).concat(path.slice().reverse().map(([x, y]) => `${(x + w).toFixed(1)}px ${y.toFixed(1)}px`)).join(",")})`;
  let lastFlash = 0;
  function oneFlash(k = 0.5) { const n = performance.now(); if (REDUCED || n - lastFlash < 1100) return; lastFlash = n; flash.animate([{ opacity: 0 }, { opacity: k, offset: 0.12 }, { opacity: 0 }], { duration: 480, easing: "ease-out" }); }   // ≤ 1 flash / second (WCAG 2.3.1)

  /* ------------------------------------------------------------ the player: one rAF loop, one sampler ------------------------------------------------------------ */
  let shot = null, shotLayer = null, shotT0 = 0, tr = null, tour = AD, si = 0, ended = false, wordShown = "";
  async function begin(list, idx) {
    if (stopped) return;
    const s = list[idx], back = 1 - front, B = layers[back], F = layers[front];
    await put(B, s.p);
    if (stopped) return;
    want(list[(idx + 1) % list.length].p);   // preload + decode the next shot while this one plays
    applyState(B, sampleMove(s, 0));
    const kind = REDUCED ? "fade" : (shot ? s.tr : "cut");
    B.d.style.zIndex = 2; F.d.style.zIndex = 1; B.d.style.opacity = 1; B.d.style.clipPath = ""; B.d.style.translate = "";
    tr = { kind, t0: performance.now(), dur: (TR_SEC[kind] || 0) * 1000, B, F };
    if (kind === "bolt") { const path = boltPath(W() * (0.3 + Math.random() * 0.4)); tr.bolt = { path, br: [0, 1, 2].map(() => branch(path[4 + ((Math.random() * (path.length - 8)) | 0)], 4 + ((Math.random() * 5) | 0))) }; B.d.style.clipPath = tear(path, 0); oneFlash(0.45); if (mode !== "ad") window.dispatchEvent(new CustomEvent("ss:reel")); stage.animate([{ transform: "translate(0,0)" }, { transform: "translate(-6px,3px)" }, { transform: "translate(5px,-4px)" }, { transform: "translate(0,0)" }], { duration: 260 }); }
    else if (kind === "glide") { glideDir = -glideDir; tr.dir = glideDir; B.d.style.translate = `${100 * tr.dir}% 0`; }
    else if (kind === "dolly" || kind === "fade") { B.d.style.opacity = 0; }
    shot = s; shotLayer = B; shotT0 = performance.now(); captions(s.p);
    if (mode === "ad") { if (!adT0) adT0 = shotT0; if (SND && kind !== "cut") SND.cut(kind); showWord(s.word ? [].concat(s.word).map((k) => t(k)).join(" ") : ""); stats.classList.toggle("in", !!s.stats); if (s.stats) countStats(); }
    if (s.end && mode === "ad") endcard();
  }
  function showWord(w) {
    if (w === wordShown) return; wordShown = w;
    // the old word leaves SHARP (a quick slide up, never a blur), then the new one lands and stays crisp until replaced
    const handoff = word.childElementCount && !REDUCED ? 0.22 : 0;   // the new word lands only after the old one has left: never two words on top of each other
    if (handoff) { const ghost = word.cloneNode(true); ghost.removeAttribute("id"); ghost.classList.add("out"); ghost.setAttribute("aria-hidden", "true"); word.parentNode.insertBefore(ghost, word); setTimeout(() => ghost.remove(), 320); }
    word.textContent = ""; word.classList.remove("in");
    w.split(" ").forEach((part, i) => { const sp = el("span", null, part); sp.style.animationDelay = (handoff + i * 0.07) + "s"; word.append(sp, " "); });
    // long words (Tamil, Malayalam, German-length phrases) shrink to fit one line instead of running off-screen
    word.style.fontSize = ""; const maxW = innerWidth * 0.9; let fs = parseFloat(getComputedStyle(word).fontSize), guard = 0;
    while (word.scrollWidth > maxW && guard++ < 8) { fs *= 0.86; word.style.fontSize = fs + "px"; }
    void word.offsetWidth; if (w) word.classList.add("in");
  }
  /* the stat slam: real numbers from the engine, counted up on the beat */
  let statVals = [171567, 60, 1];
  fetch(API + "/health").then((r) => (r.ok ? r.json() : null)).then((h) => { if (h && h.cities) statVals[0] = h.cities; }).catch(() => {});
  function countStats() {
    const nodes = stats.querySelectorAll("b"), t0 = performance.now(), fmt = (v) => Math.round(v).toLocaleString("en-IN");
    stats.querySelectorAll("[data-k]").forEach((n) => (n.textContent = t(n.dataset.k)));
    (function up(n) { const k = Math.max(0, Math.min(1, (n - t0) / 850)), e = 1 - Math.pow(1 - k, 3);
      nodes[0].textContent = fmt(statVals[0] * e); nodes[1].textContent = fmt(statVals[1] * e); nodes[2].textContent = "<" + Math.max(1, Math.round(statVals[2] * e)) + "s";
      if (k < 1 && stats.classList.contains("in")) requestAnimationFrame(up); })(t0);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    // fade the reel out as the hero scrolls away; while it fully covers the screen the 3D film can skip rendering
    const p = Math.min(1, scrollY / (innerHeight * 0.9)), op = 1 - Math.max(0, Math.min(1, (p - 0.15) / 0.6));
    if (op !== frame.op) { frame.op = op; root.style.opacity = op.toFixed(3); const v = op > 0.01; root.style.visibility = v ? "visible" : "hidden"; document.body.classList.toggle("reel-off", !v); D("reelHud").style.opacity = Math.max(0, 1 - p * 2.4).toFixed(3); D("reelHud").style.visibility = p > 0.42 ? "hidden" : "visible"; }
    window.SS_REEL_COVER = op >= 0.99;
    if (p > 0.05 && mode === "ad") finishAd(true);
    visible = op > 0.01;
    // once you start scrolling away the reel freezes on its current frame: all the GPU goes to the 3D film arriving
    if (!visible || document.hidden || !shot || p > 0.08) { if (p > 0.08 && shot) shotT0 += now - (frame.last || now); frame.last = now; return; }
    frame.last = now;
    // Ken Burns: the incoming layer and (during the transition) the outgoing one both keep moving
    const u = (now - shotT0) / (shot.dur * 1000);
    if (FINE && !REDUCED) { P.sx += (((P.x / innerWidth) - 0.5) * -1.4 - P.sx) * 0.06; P.sy += (((P.y / innerHeight) - 0.5) * -1.0 - P.sy) * 0.06; glow.style.transform = `translate(${P.x - 260}px, ${P.y - 260}px)`; }
    if (!REDUCED && shotLayer) applyState(shotLayer, sampleMove(shot, u), P.sx, P.sy);
    if (tr) {
      const k = tr.dur ? Math.min(1, (now - tr.t0) / tr.dur) : 1, e = ease(k);
      if (tr.kind === "bolt") { tr.B.d.style.clipPath = tear(tr.bolt.path, e * Math.hypot(W(), H())); drawBolt(tr.bolt, k < 0.35 ? (Math.sin(now / 18) > -0.2 ? 1 : 0.35) : Math.max(0, 1 - (k - 0.35) / 0.4)); }
      // glide: a camera pan — the new photo slides in while the old one slides out at a slower parallax speed, no blur
      else if (tr.kind === "glide") { tr.B.d.style.translate = `${((1 - e) * 100 * tr.dir).toFixed(2)}% 0`; tr.F.d.style.translate = `${(-e * 38 * tr.dir).toFixed(2)}% 0`; tr.F.d.style.opacity = (1 - 0.45 * e).toFixed(3); }
      // dolly: the camera pushes gently through the old photo while the new one settles in
      else if (tr.kind === "dolly") { tr.B.d.style.opacity = e.toFixed(3); tr.B.im.style.scale = (1.06 - 0.06 * e).toFixed(4); tr.F.im.style.scale = (1 + 0.07 * e).toFixed(4); }
      else if (tr.kind === "fade") { tr.B.d.style.opacity = e.toFixed(3); }
      if (k >= 1) {
        const { B, F } = tr; tr = null;
        B.d.style.clipPath = ""; B.d.style.translate = ""; B.d.style.filter = ""; B.im.style.scale = ""; B.d.style.opacity = 1;
        F.d.style.opacity = 0; F.d.style.zIndex = 0; F.d.style.translate = ""; F.im.style.scale = ""; drawBolt(null, 0);
        front = 1 - front;
      }
    }
    if (u >= 1 && !begin.busy && !(mode === "ad" && shot.end)) {
      begin.busy = true; si = (si + 1) % tour.length;
      if (mode === "ad" && si === 0) { finishAd(false); begin.busy = false; return; }
      begin(tour, si).finally(() => (begin.busy = false));
    }
  }

  /* ------------------------------------------------------------ the end card: STOCKSHOCK is written, a bolt strikes it ------------------------------------------------------------ */
  function endcard() {
    if (SND) SND.endcard();
    showWord(""); stats.classList.remove("in"); endCard.hidden = false; endCard.classList.remove("go"); void endCard.offsetWidth; endCard.classList.add("go");
    setTimeout(() => { if (mode !== "ad") return; const r = endCard.querySelector(".re-word").getBoundingClientRect(); const path = boltPath(r.left + r.width * 0.62, r.top + r.height * 0.5); const bolt = { path, br: [branch(path[6] || path[0], 5)] };
      oneFlash(0.4); const t0 = performance.now(); (function z(n) { const k = (n - t0) / 520; drawBolt(bolt, k < 0.4 ? (Math.sin(n / 16) > -0.2 ? 1 : 0.4) : Math.max(0, 1 - (k - 0.4) / 0.6)); if (k < 1 && mode === "ad") requestAnimationFrame(z); else drawBolt(null, 0); })(t0); }, 1700);
    setTimeout(() => mode === "ad" && finishAd(false), 4400);
  }
  function finishAd(fast) {
    if (mode !== "ad") return; mode = "loop";
    try { sessionStorage.setItem("ss_ad_seen", "1"); } catch (e) {}
    showWord(""); endCard.classList.add("out"); setTimeout(() => { endCard.hidden = true; endCard.classList.remove("out", "go"); }, fast ? 0 : 700);
    document.body.classList.remove("reel-ad"); document.body.classList.add("reel-done");
    skipB.hidden = true; sndB.hidden = true; stats.classList.remove("in"); drawBolt(null, 0);
    if (SND) SND.stop(fast ? 0.5 : 2.2);
    tour = LOOP; const at = LOOP.findIndex((s) => s.p === (shot ? shot.p : -1));
    if (shot) {   // continue from the exact live frame, no jump
      const st = sampleMove(shot, (performance.now() - shotT0) / (shot.dur * 1000));
      if (at >= 0) { si = at; shot = { ...LOOP[si], from: st }; }
      else { si = LOOP.length - 1; shot = { p: shot.p, from: st, to: { ...st, zoom: st.zoom * 0.97 }, dur: fast ? 0.4 : 1.1 }; }   // a lightning frame: drift a beat, then the experiences take over
      shotT0 = performance.now();
    } else si = 0;
    captions(shot ? shot.p : 0);
    window.dispatchEvent(new CustomEvent("ss:ad-done"));
  }

  /* ------------------------------------------------------------ inputs ------------------------------------------------------------ */
  if (FINE && !REDUCED) addEventListener("pointermove", (e) => { P.x = e.clientX; P.y = e.clientY; }, { passive: true });
  const skip = () => { if (mode === "ad") finishAd(true); };
  skipB.addEventListener("click", (e) => { e.stopPropagation(); skip(); });
  function soundOn() {
    if (mode !== "ad" || !SND || SND.on) return;
    try { localStorage.setItem("ss_sound", "1"); } catch (e) {}
    const b = document.getElementById("snd"); if (b) { b.setAttribute("aria-pressed", "true"); b.textContent = "SOUND · ON"; }
    const el2 = adT0 ? (performance.now() - adT0) / 1000 : 0;
    if (SND.start(el2, Math.max(0, AD_TO_END - el2))) { sndB.classList.add("on"); setTimeout(() => (sndB.hidden = true), 900); }
  }
  sndB.addEventListener("click", (e) => { e.stopPropagation(); soundOn(); });
  document.addEventListener("pointerdown", (e) => { if (mode === "ad" && !e.target.closest(".reel-skip, select, .reel-credit a")) soundOn(); }, true);
  addEventListener("keydown", (e) => { if (mode !== "ad") return; if (e.key === "Escape") skip(); else if (!e.metaKey && !e.ctrlKey && e.key !== "Tab") soundOn(); });
  addEventListener("ss:lang", () => { if (mode === "ad" && shot && shot.word) showWord([].concat(shot.word).map((k) => t(k)).join(" ")); });

  /* ------------------------------------------------------------ go ------------------------------------------------------------ */
  let seen = false; try { seen = sessionStorage.getItem("ss_ad_seen") === "1" && !/[?&]ad=1/.test(location.search); } catch (e) {}
  const startAd = !REDUCED && !seen && scrollY < 10;
  if (startAd) { document.body.classList.add("reel-ad"); skipB.hidden = false; sndB.hidden = !SND || !SND.allowed(); } else { mode = "loop"; tour = LOOP; document.body.classList.add("reel-done"); }
  const go = () => begin(tour, 0).then(() => {
    root.classList.add("ready"); requestAnimationFrame(frame);
    if (mode === "ad" && SND && SND.allowed() && navigator.userActivation && navigator.userActivation.hasBeenActive) soundOn();
  });
  // the ad waits for the boot counter to finish (decouple the show from the work); a failsafe always starts it
  if (startAd && !document.body.classList.contains("done")) {
    let started = false; const s = () => { if (!started) { started = true; go(); } };
    new MutationObserver(() => document.body.classList.contains("done") && s()).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    setTimeout(s, 6000);
  } else go();
  window.SS_REEL = { skip: () => finishAd(true), get mode() { return mode; }, photos: PHOTOS };
})();
