/* STOCKSHOCK · AD LENS (v18) — a camera tour through one lens.
   Each real-world photo fills the screen while the camera drifts over it (a slow push in with a small sideways move, cubic
   eased, never more than ~3% of the frame); the next photo opens over it through a glowing aperture iris (or a sideways wipe
   on the glide cuts), on the soundtrack's bar. One kinetic word per photo, a stat slam of the engine's real numbers, then the
   end card writes STOCKSHOCK and a bolt strikes it while the camera pulls back over every photo of the tour, then the logo
   lifts and an animated walkthrough of the product plays (search, forecast, 60 futures, the plan, the replay, the sealed
   booking), like BriefReady's end card. After the ad the same camera keeps touring the experiences behind the
   hero (~7 s a photo, capped at 30 fps). No photo names, credits or links on screen: the licences are in PHOTO_CREDITS.md.
   Every frame is a pure function of the ad clock, so skipping, a language switch or a slow frame never desyncs it.
   Plays once per tab (?ad=1 replays); click turns sound on, Esc / Skip / scroll skips; reduced motion = no ad, still photos. */
(function () {
  const root = document.getElementById("reel"); if (!root) return;
  window.SS_REEL_COVER = scrollY < innerHeight * 0.1;
  if (!window.SS_REEL_COVER) root.style.opacity = 0;
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const LITE = (navigator.hardwareConcurrency || 8) <= 4;
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const t = (k, v) => (window.I18N ? I18N.t(k, v) : k);
  const D = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const COMMONS = "https://commons.wikimedia.org/wiki/";
  if (window.SS_PROOF) window.SS_PROOF.then((p) => { if (p && p.season_total && !window.SS_PROOF_V) window.SS_PROOF_V = p; });
  if (window.SS_PROOF_LIVE) window.SS_PROOF_LIVE.then((p) => { if (p && p.season_total) window.SS_PROOF_V = p; });
  // src: a photo bundled with the app (always local, never fetched from Commons)
  const PHOTOS = [
    { file: "Lightning_in_Dallas_2015.jpg", lic: "Public domain", storm: true },
    { file: "Airbus_A220_on_final_approach_to_Runway_27_at_Boston_during_sunset.jpg", lic: "CC BY 4.0", dest: "london", kind: "flight" },
    { file: "İstanbul_Havalimanı_Airport_2019_16.jpg", lic: "CC BY-SA 3.0 DE · Arne Müseler", dest: "dubai", kind: "flight" },
    { file: "Departures_board_at_Miami_Airport_in_Florida,_US.jpg", lic: "CC BY-SA 2.0", dest: "singapore", kind: "flight" },
    { file: "Diamonds_Thudufushi_Beach_and_Water_Villas,_May_2017_-08.jpg", lic: "CC BY-SA 4.0 · Martin Falbisoner", dest: "maldives", kind: "hotel" },
    { src: "reel/dubai.webp", title: "Dubai · Sheikh Zayed Road at blue hour", lic: "team photo", dest: "dubai", kind: "hotel" },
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
  const AD_VER = "v22";   // bump with the ad: a tab that saw an older ad sees the new one once
  const SND = window.SS_ADSOUND || null;
  const BT = (SND && SND.BEAT) || 60 / 112, SHOT = BT * 4, TRANS = BT * 1.7;   // 4 beats a photo (~2.1 s): ~0.9 s glide, then a hold
  // the ad: 10 photos, one word each (problem → tension → turn), the cut sound matched to each glide
  const AD = [
    { p: 0, w: "ad.w1", cut: "cut" }, { p: 1, w: "ad.w2", cut: "bolt" }, { p: 2, w: "ad.w3", cut: "glide" }, { p: 3, w: "ad.w4", cut: "dolly" },
    { p: 4, w: "ad.w5", cut: "glide" }, { p: 5, w: "ad.w6", cut: "dolly" }, { p: 6, w: "ad.w7", cut: "bolt" }, { p: 7, w: ["ad.w8", "ad.w9"], cut: "glide" },
    { p: 10, w: "ad.w10", cut: "dolly" }, { p: 11, w: "ad.w11", cut: "bolt" },
  ];
  const N = AD.length, SLAM_AT = N * SHOT, END_AT = SLAM_AT + BT * 4;
  // the end card: the camera pulls back over the whole tour (every photo of the ad on one wall, a route through them), then
  // the logo lifts and a product walkthrough plays: six screens, three beats each, then the sealed booking and the hero
  const SCN = BT * 3, TOUR_AT = END_AT + 2.5, TOUR_N = 6, HERO_AT = TOUR_AT + TOUR_N * SCN + 1.3;
  // after the ad (and on every later visit): experiences only, never the lightning frames
  const LOOP_P = [5, 13, 1, 4, 14, 2, 8, 15, 3, 10, 7, 9].filter((i) => PHOTOS[i] && !PHOTOS[i].storm);
  const PER = REDUCED ? 8 : 7;   // seconds per photo in the loop
  const EIO = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* ------------------------------------------------------------ DOM ------------------------------------------------------------ */
  const stage = root.querySelector(".reel-stage"), cv = root.querySelector(".reel-bolt"), g = cv.getContext("2d"), flash = root.querySelector(".reel-flash"), glow = root.querySelector(".reel-glow");
  const word = D("reelWord"), endCard = D("reelEnd"), skipB = D("reelSkip"), sndB = D("reelSnd"), stats = D("reelStats");
  root.classList.add("lens");
  const world = el("div", "world"), wire = el("canvas", "lens-iris"), wg = wire.getContext("2d");
  stage.append(world, wire);
  (function grain() { try { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), im = x.createImageData(128, 128); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 22; } x.putImageData(im, 0, 0); const gr = root.querySelector(".reel-grain"); if (gr) gr.style.backgroundImage = `url(${c.toDataURL()})`; } catch (e) { /* no 2D canvas: no grain */ } })();

  /* ------------------------------------------------------------ photos: local → Commons → drawn scene, decoded before use ------------------------------------------------------------ */
  const remote = (f) => `${COMMONS}Special:FilePath/${encodeURIComponent(f)}?width=${LITE ? 1280 : 1920}`;
  const local = (i) => `reel/${String(i + 1).padStart(2, "0")}.webp`;   // WebP: about half the bytes of the JPEGs
  const localJpg = (i) => `reel/${String(i + 1).padStart(2, "0")}.jpg`;   // a freshly downloaded reel (fetch script) may still be JPEG
  const hasLocal = fetch("reel/index.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).then((j) => !!(j && j.local)).catch(() => false);   // the manifest always exists, so no 404 on a fresh clone
  const cache = new Map();
  function want(i) {
    if (cache.has(i)) return cache.get(i);
    const pr = hasLocal.then((L) => new Promise((res) => {
      const ph = PHOTOS[i], tries = ph.src ? [ph.src] : L ? [local(i), localJpg(i), remote(ph.file)] : [remote(ph.file)]; let k = 0;
      const im = new Image(); im.decoding = "async";
      const next = () => { if (k >= tries.length) return res(null); im.src = tries[k++]; if (im.decode) im.decode().then(() => res(im.src), next); else { im.onload = () => res(im.src); im.onerror = next; } };
      next();
      setTimeout(() => res(null), 9000);   // a stalled photo never holds the ad: the drawn scene stands in
    }));
    cache.set(i, pr); return pr;
  }
  function drawn(i) {   // offline + no photo: a drawn scene in the brand colours, so the ring is never blank
    const c = document.createElement("canvas"), w = (c.width = 1280), h = (c.height = 720), x = c.getContext("2d"), hue = [265, 200, 330, 45, 280, 210, 20, 300, 190, 240, 15, 260, 200, 30, 180, 220][i % 16];
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, `hsl(${hue},55%,9%)`); gr.addColorStop(0.65, `hsl(${hue},45%,18%)`); gr.addColorStop(1, "#07060f"); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    let s = i * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.05})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h * 0.5, 80 + rnd() * 220, 20 + rnd() * 60, 0, 0, 7); x.fill(); }
    x.fillStyle = "#05040c"; x.beginPath(); x.moveTo(0, h); for (let X = 0; X <= w; X += 24) x.lineTo(X, h - 50 - Math.abs(Math.sin(X * 0.03 + i)) * 70 - (rnd() < 0.15 ? 80 : 0)); x.lineTo(w, h); x.fill();
    if (PHOTOS[i].storm) { x.strokeStyle = "rgba(255,240,180,.9)"; x.lineWidth = 2.4; x.shadowColor = "#ffd21f"; x.shadowBlur = 16; x.beginPath(); let px = w * (0.3 + rnd() * 0.4), py = 0; x.moveTo(px, py); while (py < h * 0.7) { px += (rnd() - 0.5) * 60; py += 22 + rnd() * 26; x.lineTo(px, py); } x.stroke(); }
    else { const sun = x.createRadialGradient(w * 0.7, h * 0.62, 10, w * 0.7, h * 0.62, 320); sun.addColorStop(0, "rgba(255,190,90,.55)"); sun.addColorStop(1, "rgba(255,190,90,0)"); x.fillStyle = sun; x.fillRect(0, 0, w, h); }
    return c.toDataURL("image/jpeg", 0.8);
  }

  /* ------------------------------------------------------------ the lens: one photo fills the screen, the camera drifts over it, an aperture opens on the next ------------------------------------------------------------ */
  let items = [], W = innerWidth, H = innerHeight;
  const SM = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
  function moveFor(n) {   // a seeded camera move per photo: a slow push in with a sideways drift (never more than ~3% of the frame)
    let s = n * 7919 + 13; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280); const d = r() < 0.5 ? -1 : 1;
    return { x0: d * (1 + r() * 1.6), y0: (r() - 0.5) * 1.6, z0: 1.05 + r() * 0.02, x1: -d * (1 + r() * 1.6), y1: (r() - 0.5) * 1.6, z1: 1.11 + r() * 0.03, cx: 34 + r() * 32, cy: 34 + r() * 30 };
  }
  function build(list) {
    world.textContent = "";
    // only the first photos load straight away; the rest follow one after another, so the first paint isn't waiting on
    // every photo of the ad (they used to be fetched all at once, ~5 MB before anything else)
    let chain = Promise.resolve();
    items = list.map((p, n) => {
      const img = el("img"); img.alt = ""; img.draggable = false; img.decoding = "async";
      const go = () => want(p).then((src) => { img.src = src || drawn(p); });
      if (n < 3) go(); else chain = chain.then(go);
      const fig = el("figure", "ph"); fig.appendChild(img); fig.style.visibility = "hidden"; world.appendChild(fig);
      return { fig, p, n, go, m: moveFor(n), on: false, _t: "", _c: "", _z: "" };
    });
    layout();
  }
  function layout() {
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight;
    const dpr = Math.min(1.25, devicePixelRatio || 1); wire.width = W * dpr; wire.height = H * dpr; wg.setTransform(dpr, 0, 0, dpr, 0, 0);
    sizeCv();
  }
  addEventListener("resize", () => { if (items.length) layout(); });
  function put(it, v, extra, clip, z) {   // v: 0..1 through this photo's camera move
    const m = it.m, e = SM(v), x = m.x0 + (m.x1 - m.x0) * e + (extra.x || 0), y = m.y0 + (m.y1 - m.y0) * e, sc = m.z0 + (m.z1 - m.z0) * e + (extra.z || 0);
    const tr = `translate3d(${x.toFixed(2)}%,${y.toFixed(2)}%,0) scale(${sc.toFixed(4)})`;
    if (!it.on) { it.on = true; it.fig.style.visibility = "visible"; if (it.go && !it.fig.firstChild.src) it.go(); }   // its turn came first: load now
    if (it._t !== tr) { it.fig.style.transform = tr; it._t = tr; }
    if (it._c !== clip) { it.fig.style.clipPath = clip; it._c = clip; }
    if (it._z !== z) { it.fig.style.zIndex = z; it._z = z; }
  }
  function hideAll(keep) { items.forEach((it) => { if (it.on && !keep.includes(it)) { it.on = false; it.fig.style.visibility = "hidden"; } }); }
  let iris = null;   // the aperture ring drawn at the edge of the opening frame
  function drawIris(cx, cy, r, u) {
    wg.clearRect(0, 0, W, H); if (u <= 0 || u >= 1) return;
    const a = Math.sin(Math.PI * u), gr = wg.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, "#ffd21f"); gr.addColorStop(0.5, "#ff3d81"); gr.addColorStop(1, "#2ee6f0");
    wg.globalAlpha = a * 0.9; wg.lineWidth = 2.5; wg.strokeStyle = gr; wg.beginPath(); wg.arc(cx, cy, r, 0, 7); wg.stroke();
    wg.globalAlpha = a * 0.25; wg.lineWidth = 14; wg.beginPath(); wg.arc(cx, cy, r + 6, 0, 7); wg.stroke(); wg.globalAlpha = 1;
  }
  // shot i at local 0..1: the first `glide` of it opens photo i over photo i-1 (an aperture iris, or a sideways wipe), the rest holds and drifts
  function sample(i, local, glide, first, style) {
    const n = items.length, cur = items[i], prev = first ? null : items[(i - 1 + n) % n], span = 1 + glide;
    if (local >= glide || !prev) { put(cur, (local + (prev ? 0 : glide)) / span, {}, "none", "2"); hideAll([cur]); drawIris(0, 0, 0, 0); return; }
    const u = EIO(local / glide);
    put(prev, (1 + local) / span, { z: u * 0.04, x: style === "wipe" ? -u * 3 : 0 }, "none", "1");
    if (style === "wipe") { put(cur, local / span, { x: (1 - u) * 7 }, `inset(0 0 0 ${((1 - u) * 100).toFixed(2)}%)`, "2"); drawIris(0, 0, 0, 0); }
    else {
      const R = Math.hypot(W, H) * 0.62 * u, cx = W * cur.m.cx / 100, cy = H * cur.m.cy / 100;
      put(cur, local / span, { z: (1 - u) * 0.06 }, `circle(${R.toFixed(1)}px at ${cur.m.cx.toFixed(1)}% ${cur.m.cy.toFixed(1)}%)`, "2"); drawIris(cx, cy, R, u);
    }
    hideAll([cur, prev]);
  }
  function overview(u, from) {   // the stat slam: the last photo pulls back and dims under the numbers
    const k = from == null ? items.length - 1 : from, it = items[k]; if (!it) return;
    put(it, 1, { z: -0.06 * EIO(u) }, "none", "2"); hideAll([it]); drawIris(0, 0, 0, 0);
    const o = (1 - 0.45 * EIO(u)).toFixed(2); if (world.style.opacity !== o) world.style.opacity = o;
  }

  // the end card's overview: every photo of the ad on one wall, in the order the ad showed them (a snake, so the route never
  // jumps), and the camera pulls back from the last photo until the whole tour is in frame, then drifts
  function wallPos(k) {
    const n = items.length, port = H > W, cols = port ? 2 : Math.ceil(n / 2), rows = Math.ceil(n / cols);
    const s = port ? Math.min(0.16, 0.86 / rows) : Math.min(0.17, 0.9 / cols), gx = 0.018, gy = gx * W / H;
    const r = Math.floor(k / cols), c0 = k % cols, c = r % 2 ? cols - 1 - c0 : c0;
    return { s, x: 0.5 + (c - (cols - 1) / 2) * (s + gx), y: 0.5 + (r - (rows - 1) / 2) * (s + gy) };
  }
  let wallClip = [];
  function wall(tt) {   // tt: seconds since the end card began
    const n = items.length, last = n - 1, L = wallPos(last), m = items[last].m, e = EIO(Math.min(1, tt / 2.4));
    const z0 = Math.log((m.z1 - 0.06) / L.s), Z = Math.exp(z0 * (1 - e)) * (1 + 0.004 * Math.max(0, tt - 2.4));
    const fx = L.x + (0.5 - L.x) * e, fy = L.y + (0.5 - L.y) * e;
    for (let k = 0; k < n; k++) {
      const it = items[k], P2 = wallPos(k), sc = P2.s * Z;
      let x = (P2.x - fx) * Z * 100, y = (P2.y - fy) * Z * 100;
      if (k === last) { x += m.x1 * (1 - e); y += m.y1 * (1 - e); }
      const tr = `translate3d(${x.toFixed(2)}%,${y.toFixed(2)}%,0) scale(${sc.toFixed(4)})`;
      if (!it.on) { it.on = true; it.fig.style.visibility = "visible"; if (it.go && !it.fig.firstChild.src) it.go(); }   // its turn came first: load now
      if (it._t !== tr) { it.fig.style.transform = tr; it._t = tr; }
      const cl = e > 0.02 ? `inset(0 round ${(14 * e / sc).toFixed(0)}px)` : "none";
      if (it._c !== cl) { it.fig.style.clipPath = cl; it._c = cl; }
      const z = k === last ? "3" : "2"; if (it._z !== z) { it.fig.style.zIndex = z; it._z = z; }
      wallClip[k] = [W * (0.5 + x / 100), H * (0.5 + y / 100), sc];
    }
    const o = (tt < TOUR_AT - END_AT ? 0.55 + 0.35 * e : Math.max(0.42, 0.9 - (tt - (TOUR_AT - END_AT)) * 0.9)).toFixed(2);
    if (world.style.opacity !== o) world.style.opacity = o;
    route(Math.min(1, Math.max(0, (tt - 1.1) / 1.6)), tt);
  }
  function route(u, tt) {   // the glowing route through the tour, drawn on, then a comet runs along it
    wg.clearRect(0, 0, W, H); if (u <= 0) return;
    const pts = wallClip.slice(0, items.length), seg = pts.length - 1, upto = u * seg;
    const gr = wg.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "#ffd21f"); gr.addColorStop(0.5, "#ff3d81"); gr.addColorStop(1, "#2ee6f0");
    wg.lineCap = "round"; wg.lineJoin = "round"; wg.strokeStyle = gr;
    const path = () => { wg.beginPath(); wg.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= Math.ceil(upto); i++) { const f = Math.min(1, upto - (i - 1)), a = pts[i - 1], b = pts[i]; wg.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); } };
    wg.globalAlpha = 0.22; wg.lineWidth = 10; path(); wg.stroke();
    wg.globalAlpha = 0.95; wg.lineWidth = 2.4; path(); wg.stroke();
    for (let i = 0; i <= Math.floor(upto); i++) { wg.globalAlpha = 1; wg.fillStyle = i === 0 ? "#ffd21f" : i === seg ? "#2ee6f0" : "#fff"; wg.beginPath(); wg.arc(pts[i][0], pts[i][1], 4.5, 0, 7); wg.fill(); }
    if (u >= 1) {   // the comet: one lap of the route every 3.2 s
      const q = ((tt - 2.7) / 3.2) % 1 * seg, i = Math.min(seg - 1, Math.floor(q)), f = q - i, a = pts[i], b = pts[i + 1];
      const cx = a[0] + (b[0] - a[0]) * f, cy = a[1] + (b[1] - a[1]) * f, rg = wg.createRadialGradient(cx, cy, 0, cx, cy, 18);
      rg.addColorStop(0, "rgba(255,255,255,.95)"); rg.addColorStop(1, "rgba(255,210,31,0)"); wg.fillStyle = rg; wg.globalAlpha = 1; wg.beginPath(); wg.arc(cx, cy, 18, 0, 7); wg.fill();
    }
    wg.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ lightning: the STOCKSHOCK cut, at most one flash a second ------------------------------------------------------------ */
  const CW = () => cv.clientWidth, CH = () => cv.clientHeight;
  function sizeCv() { const d = Math.min(devicePixelRatio || 1, 1.25); cv.width = Math.max(1, CW() * d); cv.height = Math.max(1, CH() * d); g.setTransform(d, 0, 0, d, 0, 0); }
  function boltPath(x0, y1 = CH() + 10) { const pts = [[x0, -10]]; let x = x0, y = -10; while (y < y1) { y += Math.max(6, CH() / 26); x += (Math.random() - 0.5) * CW() * 0.06; pts.push([x, y]); } return pts; }
  function branch(from, n) { const out = [from.slice()]; let [x, y] = from; const dir = Math.random() < 0.5 ? -1 : 1; for (let k = 0; k < n; k++) { x += dir * (10 + Math.random() * 40); y += 12 + Math.random() * 26; out.push([x, y]); } return out; }
  function stroke(pts, w, col, blur) { g.strokeStyle = col; g.lineWidth = w; g.shadowColor = col; g.shadowBlur = blur; g.lineJoin = "round"; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  function drawBolt(b, a) { g.clearRect(0, 0, CW(), CH()); if (!b || a <= 0) return; g.globalAlpha = a; stroke(b.path, 9, "rgba(46,230,240,.35)", 30); stroke(b.path, 3.2, "#fff6cf", 18); stroke(b.path, 1.3, "#ffffff", 4); b.br.forEach((x) => { stroke(x, 2, "rgba(255,210,31,.8)", 12); stroke(x, 0.8, "#fff", 2); }); g.globalAlpha = 1; g.shadowBlur = 0; }
  let lastFlash = 0;
  function oneFlash(k = 0.5) { const n = performance.now(); if (REDUCED || n - lastFlash < 1100) return; lastFlash = n; flash.animate([{ opacity: 0 }, { opacity: k, offset: 0.12 }, { opacity: 0 }], { duration: 480, easing: "ease-out" }); }
  function strike(x, y) {
    if (REDUCED) return;
    const path = boltPath(x == null ? CW() * (0.3 + Math.random() * 0.4) : x, y); const b = { path, br: [0, 1].map(() => branch(path[4 + ((Math.random() * Math.max(1, path.length - 8)) | 0)] || path[0], 4 + ((Math.random() * 5) | 0))) };
    oneFlash(0.4); const t0 = performance.now();
    (function z(n) { const k = (n - t0) / 560; drawBolt(b, k < 0.4 ? (Math.sin(n / 16) > -0.2 ? 1 : 0.4) : Math.max(0, 1 - (k - 0.4) / 0.6)); if (k < 1) requestAnimationFrame(z); else drawBolt(null, 0); })(t0);
    window.dispatchEvent(new CustomEvent("ss:reel"));
  }

  /* ------------------------------------------------------------ words + the stat slam ------------------------------------------------------------ */
  let wordShown = "";
  function showWord(w) {
    if (w === wordShown) return; wordShown = w;
    // the old word leaves sharp (a quick slide up), the new one lands only after it has gone: never two words at once
    const handoff = word.childElementCount && !REDUCED ? 0.22 : 0;
    if (handoff) { const ghost = word.cloneNode(true); ghost.removeAttribute("id"); ghost.classList.add("out"); ghost.setAttribute("aria-hidden", "true"); word.parentNode.insertBefore(ghost, word); setTimeout(() => ghost.remove(), 320); }
    word.textContent = ""; word.classList.remove("in");
    w.split(" ").forEach((part, i) => { if (!part) return; const sp = el("span", null, part); sp.style.animationDelay = (handoff + i * 0.07) + "s"; word.append(sp, " "); });
    word.style.fontSize = ""; const maxW = innerWidth * 0.9; let fs = parseFloat(getComputedStyle(word).fontSize), guard = 0;
    while (word.scrollWidth > maxW && guard++ < 8) { fs *= 0.86; word.style.fontSize = fs + "px"; }
    void word.offsetWidth; if (w) word.classList.add("in");
  }
  const statVals = [171567, 60, 1];
  fetch(API + "/health").then((r) => (r.ok ? r.json() : null)).then((h) => { if (h && h.cities) statVals[0] = h.cities; }).catch(() => {});
  function countStats() {
    const nodes = stats.querySelectorAll("b"), t0 = performance.now(), fmt = (v) => Math.round(v).toLocaleString("en-IN");
    stats.querySelectorAll("[data-k]").forEach((n) => (n.textContent = t(n.dataset.k)));
    (function up(n) { const k = Math.max(0, Math.min(1, (n - t0) / 850)), e = 1 - Math.pow(1 - k, 3);
      nodes[0].textContent = fmt(statVals[0] * e); nodes[1].textContent = fmt(statVals[1] * e); nodes[2].textContent = "<" + Math.max(1, Math.round(statVals[2] * e)) + "s";
      if (k < 1 && stats.classList.contains("in")) requestAnimationFrame(up); })(t0);
  }
  function endcard() {
    if (SND) SND.endcard();
    showWord(""); stats.classList.remove("in"); endCard.hidden = false; endCard.classList.remove("go"); void endCard.offsetWidth; endCard.classList.add("go");
    setTimeout(() => { if (mode !== "ad") return; const w = endCard.querySelector(".re-word"); const r = w ? w.getBoundingClientRect() : { left: CW() / 2, top: CH() / 2, width: 0, height: 0 }; strike(r.left + r.width * 0.62, r.top + r.height * 0.5); }, 1700);
  }

  /* ------------------------------------------------------------ the end card's product walkthrough ------------------------------------------------------------ */
  // a small command-centre window plays the product in six screens. Example numbers on simulated demand, labelled as such; the
  // replay figures are the engine's Goa replay on simulated history (see the README). Text only through textContent.
  const hud = D("reelHud"), tour = el("div", "reel-tour"); tour.id = "reelTour"; tour.hidden = true; tour.setAttribute("aria-hidden", "true");
  const tw = el("div", "rt-win"), tbar = el("div", "rt-bar"), tsim = el("span", "rt-sim"), tbody = el("div", "rt-body"), rail = el("ol", "rt-rail"), pane = el("div", "rt-pane");
  const tkick = el("p", "rt-kick"), th = el("p", "rt-h"), viz = el("div", "rt-viz"), prog = el("div", "rt-prog"), progB = el("b");
  tbar.append(el("i"), el("i"), el("i"), el("span", "rt-url"), tsim); prog.append(progB);
  pane.append(tkick, th, viz); tbody.append(rail, pane); tw.append(tbar, prog, tbody); tour.append(tw);
  (hud || root).appendChild(tour);
  const fmtIN = (v) => Math.round(v).toLocaleString("en-IN");
  function count(node, to, ms, fmt, delay = 0) {   // a number that counts up on the beat
    const t1 = performance.now() + delay;   // v22: a timer, not animation frames, so the number lands even where frames are throttled
    const up = () => { if (mode !== "ad") { clearInterval(iv); return; } const k = Math.max(0, Math.min(1, (performance.now() - t1) / ms)), e2 = 1 - Math.pow(1 - k, 3); node.textContent = fmt(to * e2); if (k >= 1) clearInterval(iv); };
    const iv = setInterval(up, 33); up();
  }
  let sealHash = "a71c…e08";   // replaced by a real SHA-256 where the browser has crypto.subtle
  try { crypto.subtle.digest("SHA-256", new TextEncoder().encode("stockshock|goa|plan|example")).then((b) => { const h = [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); sealHash = h.slice(0, 4) + "…" + h.slice(-3); }).catch(() => {}); } catch (e) {}
  const SCENES = [
    { r: "tour.r1", h: "tour.h1", v(box) {
      const f = el("div", "rt-search"), q = el("span", "rt-q"), car = el("i", "rt-caret"); f.append(el("span", "rt-glass", "⌕"), q, car);
      const res = el("div", "rt-res"); res.append(el("b", null, "Goa · India"), el("span", null, t("tour.ready")));
      box.append(f, res); const word = "Goa"; let i = 0;
      const ty = setInterval(() => { if (mode !== "ad" || i >= word.length) { clearInterval(ty); return; } q.textContent += word[i++]; }, 120);
    } },
    { r: "tour.r2", h: "tour.h2", v(box) {
      const ch = el("div", "rt-bars"), H8 = [0.42, 0.5, 0.47, 0.61, 0.72, 0.92, 0.8, 0.66];
      H8.forEach((v, i) => { const c = el("div", "rt-col"), band = el("i", "rt-band"), bar = el("b", "rt-bar1"); const lo = Math.max(0, v - 0.12), hi = Math.min(1, v + 0.12); band.style.bottom = lo * 100 + "%"; band.style.height = (hi - lo) * 100 + "%"; bar.style.height = v * 100 + "%"; c.style.setProperty("--d", i * 0.07 + "s"); c.append(band, bar); ch.append(c); });
      const lg = el("p", "rt-note"); lg.append(el("i", "rt-sw"), " " + t("tour.band")); box.append(ch, lg);
    } },
    { r: "tour.r3", h: "tour.h3", v(box) {
      const gwrap = el("div", "rt-grid"); let s2 = 77; const rnd = () => ((s2 = (s2 * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 60; i++) { const c = el("i"); const r = rnd(); c.className = r < 0.1 ? "bad" : r < 0.2 ? "amb" : "ok"; c.style.setProperty("--d", (i * 0.016).toFixed(3) + "s"); gwrap.append(c); }
      const n = el("p", "rt-big"), b = el("b", null, "0"); n.append(b, " " + t("tour.fut")); box.append(gwrap, n); count(b, 60, 900, fmtIN, 120);
      const lg = el("p", "rt-note"); lg.append(el("i", "rt-sw ok"), " " + t("tour.okk") + "  ", el("i", "rt-sw amb"), " " + t("tour.left") + "  ", el("i", "rt-sw bad"), " " + t("tour.sell")); box.append(lg);
    } },
    { r: "tour.r4", h: "tour.h4", v(box) {
      [["tour.fl", "tour.buy", "buy", 380, "tour.seats"], ["tour.ho", "tour.lock", "lock", 140, "tour.rooms"], ["tour.ex", "tour.live", "live", 0, ""]].forEach((r, i) => {
        const row = el("div", "rt-row"), q = el("b", "rt-qty"); row.style.setProperty("--d", i * 0.18 + "s");
        row.append(el("span", "rt-k", t(r[0])), el("span", "rt-chip " + r[2], t(r[1])), q, el("span", "rt-u", r[4] ? t(r[4]) : "—")); box.append(row);
        if (r[3]) count(q, r[3], 700, fmtIN, 180 + i * 180); else q.textContent = "";
      });
    } },
    { r: "tour.r5", h: "tour.h5", v(box) {
      // the engine's own season replay (proof.js -> /api/proof): today's rule vs STOCKSHOCK over 2025-26, never typed in
      const P = window.SS_PROOF_V, inr = window.SS_INR || ((v) => "₹" + (v / 1e5).toFixed(1) + " L");
      const td = P ? P.season_total.today_profit : 0, ss = P ? P.season_total.stockshock_profit : 0, top = Math.max(td, ss, 1);
      [["tour.rule", td, "old"], ["tour.ss", ss, "new"]].forEach((r, i) => {
        const row = el("div", "rt-cmp " + r[2]), tr = el("div", "rt-track"), fill = el("b"), val = el("span", "rt-val", P ? inr(0) : "—");
        fill.style.setProperty("--w", (P ? Math.max(r[1], 0) / top * 100 : 50).toFixed(1) + "%"); fill.style.setProperty("--d", i * 0.25 + "s"); tr.append(fill);
        row.append(el("span", "rt-k", t(r[0])), tr, val); box.append(row); if (P) count(val, r[1], 600, inr, 100 + i * 150);
      });
      const d = el("p", "rt-big up"), b = el("b", null, P ? "+" + inr(0) : "—"); d.append(b, " " + t("tour.replay")); box.append(d);
      if (P) count(b, ss - td, 600, (v) => "+" + inr(v), 450);
    } },
    { r: "tour.r6", h: "tour.h6", v(box) {
      const ch = el("div", "rt-chain");
      ["#0412", "#0413", "#0414"].forEach((id, i) => { const b = el("div", "rt-blk"); b.style.setProperty("--d", i * 0.2 + "s"); b.append(el("span", null, t("tour.block") + " " + id), el("code", null, i === 2 ? sealHash : ["9c1e…07b", "51d0…ae4"][i])); ch.append(b); });
      const seal = el("p", "rt-seal"); seal.append(el("b", null, "✓ " + t("tour.booked")), el("code", null, sealHash)); box.append(ch, seal);
      if (SND && SND.tour) setTimeout(() => mode === "ad" && SND.tour(6, true), 900);
    } },
  ];
  let curScene = -1;
  function railBuild() { rail.textContent = ""; SCENES.forEach((sc, i) => { const li = el("li"); li.append(el("span", "rt-n", String(i + 1).padStart(2, "0")), el("span", null, t(sc.r))); rail.append(li); }); }
  function showScene(i) {
    curScene = i; const sc = SCENES[i];
    [...rail.children].forEach((li, k) => { li.classList.toggle("on", k === i); li.classList.toggle("done", k < i); });
    tkick.textContent = String(i + 1).padStart(2, "0") + " / " + String(TOUR_N).padStart(2, "0") + " · " + t(sc.r);
    th.textContent = t(sc.h); viz.textContent = ""; viz.className = "rt-viz s" + (i + 1); sc.v(viz);
    pane.classList.remove("in"); void pane.offsetWidth; pane.classList.add("in");
    if (SND && SND.tour && i < TOUR_N - 1) SND.tour(i, false);
  }
  function tourOn() { tsim.textContent = t("tour.sim"); tbar.querySelector(".rt-url").textContent = "STOCKSHOCK · " + t("tour.url"); railBuild(); tour.hidden = false; endCard.classList.add("up"); void tour.offsetWidth; tour.classList.add("in"); }
  function tourOff() { tour.classList.remove("in"); tour.hidden = true; curScene = -1; viz.textContent = ""; endCard.classList.remove("up"); }

  /* ------------------------------------------------------------ the clock ------------------------------------------------------------ */
  let mode = "ad", t0 = 0, curShot = -1, curWord = -1, slamOn = false, endOn = false, lastF = 0;
  const P = { x: innerWidth / 2, y: innerHeight / 2 };
  function frame(now) {
    requestAnimationFrame(frame);
    // fade the reel as the hero scrolls away; scrolling during the ad skips it
    const p = Math.min(1, scrollY / (innerHeight * 0.9)), op = 1 - Math.max(0, Math.min(1, (p - 0.15) / 0.6));
    if (op !== frame.op) { frame.op = op; root.style.opacity = op.toFixed(3); const v = op > 0.01; root.style.visibility = v ? "visible" : "hidden"; document.body.classList.toggle("reel-off", !v); const hud = D("reelHud"); hud.style.opacity = Math.max(0, 1 - p * 2.4).toFixed(3); hud.style.visibility = p > 0.42 ? "hidden" : "visible"; }
    window.SS_REEL_COVER = op >= 0.99;
    if (p > 0.05 && mode === "ad") finishAd(true);
    // v23: once the reel starts fading out under the scroll it holds its current photo still (only its opacity changes),
    // so it costs nothing while the Earth fades in behind it
    if (op <= 0.01 || document.hidden || !items.length || (mode === "loop" && op < 0.97)) { if (mode === "loop") t0 += now - (frame.last || now); frame.last = now; return; }   // off screen: the tour pauses where it is
    if (mode === "loop" && now - lastF < (LITE ? 40 : 33)) { frame.last = now; return; }   // behind the hero, 25–30 fps is plenty
    frame.last = now; lastF = now;
    if (FINE && !REDUCED && glow) glow.style.transform = `translate(${P.x - 260}px, ${P.y - 260}px)`;
    try {
      const tt = (now - t0) / 1000;
      if (mode === "ad") {
        if (tt >= HERO_AT) return finishAd(false);
        if (tt < SLAM_AT) {
          const i = Math.min(N - 1, Math.floor(tt / SHOT)), local = (tt - i * SHOT) / SHOT, glide = TRANS / SHOT;
          if (i !== curShot) { curShot = i; const c = AD[i].cut; if (SND && c !== "cut") SND.cut(c); if (c === "bolt") strike(); }
          sample(i, local, glide, i === 0, AD[i].cut === "glide" ? "wipe" : "iris");
          if (local >= glide * 0.55 && curWord !== i) { curWord = i; showWord([].concat(AD[i].w).map((k) => t(k)).join(" ")); }
        } else if (tt < END_AT) {
          overview(Math.min(1, (tt - SLAM_AT) / (BT * 4)));
          if (!slamOn) { slamOn = true; showWord(""); stats.classList.add("in"); countStats(); }
        } else {
          if (!endOn) { endOn = true; endcard(); }
          wall(tt - END_AT);
          if (tt >= TOUR_AT) {
            if (tour.hidden) tourOn();
            const k = Math.min(TOUR_N - 1, Math.floor((tt - TOUR_AT) / SCN)); if (k !== curScene) showScene(k);
            const pr = Math.min(1, (tt - TOUR_AT) / (TOUR_N * SCN)).toFixed(3); if (progB._p !== pr) { progB._p = pr; progB.style.transform = `scaleX(${pr})`; }
          }
        }
      } else if (REDUCED) {
        const k = Math.floor(tt / PER) % items.length; sample(k, 1, 0.3, true, "iris");
      } else {   // the hero loop: one continuous camera through the experiences, an iris and a wipe in turn
        const n = items.length, cyc = tt / PER, k = Math.floor(cyc) % n, local = cyc - Math.floor(cyc);
        sample(k, local, 0.19, cyc < 1, k % 2 ? "wipe" : "iris");
      }
    } catch (e) { console.warn("[ring]", e); }
  }
  function toLoop() {
    mode = "loop"; build(LOOP_P); world.style.opacity = "";
    t0 = performance.now();
  }
  function finishAd(fast) {
    if (mode !== "ad") return;
    try { sessionStorage.setItem("ss_ad_seen", AD_VER); } catch (e) {}
    showWord(""); endCard.classList.add("out"); tour.classList.add("out"); setTimeout(() => { endCard.hidden = true; endCard.classList.remove("out", "go"); tour.classList.remove("out"); tourOff(); }, fast ? 0 : 700);
    document.body.classList.remove("reel-ad"); document.body.classList.add("reel-done");
    skipB.hidden = true; sndB.hidden = true; stats.classList.remove("in"); drawBolt(null, 0);
    if (SND) SND.stop(fast ? 0.5 : 2.2);
    toLoop();
    window.dispatchEvent(new CustomEvent("ss:ad-done"));
  }

  /* ------------------------------------------------------------ inputs ------------------------------------------------------------ */
  if (FINE && !REDUCED) addEventListener("pointermove", (e) => { P.x = e.clientX; P.y = e.clientY; }, { passive: true });
  skipB.addEventListener("click", (e) => { e.stopPropagation(); finishAd(true); });
  function soundOn() {
    if (mode !== "ad" || !SND || SND.on) return;
    try { localStorage.setItem("ss_sound", "1"); } catch (e) {}
    const b = document.getElementById("snd"); if (b) { b.setAttribute("aria-pressed", "true"); b.textContent = "SOUND · ON"; }
    const el2 = t0 ? (performance.now() - t0) / 1000 : 0;
    if (SND.start(el2, Math.max(0, END_AT - el2))) { sndB.classList.add("on"); setTimeout(() => (sndB.hidden = true), 900); }
  }
  sndB.addEventListener("click", (e) => { e.stopPropagation(); soundOn(); });
  document.addEventListener("pointerdown", (e) => { if (mode === "ad" && !e.target.closest(".reel-skip, select")) soundOn(); }, true);
  addEventListener("keydown", (e) => { if (mode !== "ad") return; if (e.key === "Escape") finishAd(true); else if (!e.metaKey && !e.ctrlKey && e.key !== "Tab") soundOn(); });
  addEventListener("ss:lang", () => { if (mode === "ad" && curWord >= 0 && !endOn) { wordShown = ""; showWord([].concat(AD[curWord].w).map((k) => t(k)).join(" ")); } if (mode === "ad" && !tour.hidden) { tsim.textContent = t("tour.sim"); railBuild(); const k = curScene; if (k >= 0) showScene(k); } });

  /* ------------------------------------------------------------ go ------------------------------------------------------------ */
  // "seen" is remembered per ad version, so a new deploy plays its new ad once even in a tab that saw the old one
  let seen = false; try { seen = sessionStorage.getItem("ss_ad_seen") === AD_VER && !/[?&]ad=1/.test(location.search); } catch (e) {}
  const startAd = !REDUCED && !seen && scrollY < 10;
  if (startAd) { document.body.classList.add("reel-ad"); skipB.hidden = false; sndB.hidden = !SND || !SND.allowed(); build(AD.map((s) => s.p)); }
  else { document.body.classList.add("reel-done"); toLoop(); }
  const go = () => {
    // the first two photos decide when the ad can start without a stutter; a slow network never holds it past 2.5 s
    Promise.race([Promise.all(items.slice(0, 2).map((it) => want(it.p))), new Promise((r) => setTimeout(r, 2500))]).then(() => {
      if (mode === "ad") t0 = performance.now();
      root.classList.add("ready"); requestAnimationFrame(frame);
      if (mode === "ad" && SND && SND.allowed() && navigator.userActivation && navigator.userActivation.hasBeenActive) soundOn();
    });
  };
  // the ad waits for the boot counter (decouple the show from the work); a failsafe always starts it
  if (startAd && !document.body.classList.contains("done")) {
    let started = false; const s = () => { if (!started) { started = true; go(); } };
    new MutationObserver(() => document.body.classList.contains("done") && s()).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    setTimeout(s, 6000);
  } else go();
  window.SS_REEL = { skip: () => finishAd(true), get mode() { return mode; }, photos: PHOTOS, timing: { SLAM_AT, END_AT, TOUR_AT, HERO_AT, SCN } };
})();

