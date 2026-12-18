/* STOCKSHOCK · AD RING (v16) — the BriefReady camera tour, re-themed for STOCKSHOCK.
   The ad's real-world photos stand in a 3D ring (CSS 3D, no WebGL); a camera glides round the inside of the ring from one
   photo to the next (cubic in-out), pushes in and holds each one for a whole bar of the soundtrack, while a charged wire
   threads the photos it has visited. One kinetic word per photo, a stat slam of the engine's real numbers, a God's-eye
   view of the whole ring, then the end card writes STOCKSHOCK and a bolt strikes it. After the ad the SAME camera keeps
   touring the ring behind the hero (experiences only, ~7 s a photo, capped at 30 fps), with live radar captions.
   Every frame is a pure function of the ad clock, so skipping, a language switch or a slow frame never desyncs it.
   Plays once per tab (?ad=1 replays); click turns sound on, Esc / Skip / scroll skips; reduced motion = no ad.
   Photos: frontend/reel/NN.jpg (others/fetch_reel_photos.py) → Wikimedia Commons → a drawn canvas scene. */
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
  const SND = window.SS_ADSOUND || null;
  const BT = (SND && SND.BEAT) || 60 / 112, SHOT = BT * 4, TRANS = BT * 1.7;   // 4 beats a photo (~2.1 s): ~0.9 s glide, then a hold
  // the ad: 10 photos, one word each (problem → tension → turn), the cut sound matched to each glide
  const AD = [
    { p: 0, w: "ad.w1", cut: "cut" }, { p: 1, w: "ad.w2", cut: "bolt" }, { p: 2, w: "ad.w3", cut: "glide" }, { p: 3, w: "ad.w4", cut: "dolly" },
    { p: 4, w: "ad.w5", cut: "glide" }, { p: 5, w: "ad.w6", cut: "dolly" }, { p: 6, w: "ad.w7", cut: "bolt" }, { p: 7, w: ["ad.w8", "ad.w9"], cut: "glide" },
    { p: 10, w: "ad.w10", cut: "dolly" }, { p: 11, w: "ad.w11", cut: "bolt" },
  ];
  const N = AD.length, SLAM_AT = N * SHOT, END_AT = SLAM_AT + BT * 4, HERO_AT = END_AT + 4.4;
  // after the ad (and on every later visit): experiences only, never the lightning frames
  const LOOP_P = [5, 13, 1, 4, 14, 2, 8, 15, 3, 10, 7, 9].filter((i) => PHOTOS[i] && !PHOTOS[i].storm);
  const PER = REDUCED ? 8 : 7;   // seconds per photo in the loop
  const EIO = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* ------------------------------------------------------------ DOM ------------------------------------------------------------ */
  const stage = root.querySelector(".reel-stage"), cv = root.querySelector(".reel-bolt"), g = cv.getContext("2d"), flash = root.querySelector(".reel-flash"), glow = root.querySelector(".reel-glow");
  const word = D("reelWord"), endCard = D("reelEnd"), credit = D("reelCredit"), live = D("reelLive"), skipB = D("reelSkip"), sndB = D("reelSnd"), stats = D("reelStats");
  root.classList.add("ring");
  const world = el("div", "world"), wire = el("canvas", "ring-wire"), wg = wire.getContext("2d");
  stage.append(world, wire);
  (function grain() { try { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), im = x.createImageData(128, 128); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 22; } x.putImageData(im, 0, 0); const gr = root.querySelector(".reel-grain"); if (gr) gr.style.backgroundImage = `url(${c.toDataURL()})`; } catch (e) { /* no 2D canvas: no grain */ } })();

  /* ------------------------------------------------------------ photos: local → Commons → drawn scene, decoded before use ------------------------------------------------------------ */
  const remote = (f) => `${COMMONS}Special:FilePath/${encodeURIComponent(f)}?width=${LITE ? 1280 : 1920}`;
  const local = (i) => `reel/${String(i + 1).padStart(2, "0")}.jpg`;
  const hasLocal = fetch("reel/CREDITS.md", { method: "HEAD", cache: "no-store" }).then((r) => r.ok).catch(() => false);
  const cache = new Map();
  function want(i) {
    if (cache.has(i)) return cache.get(i);
    const pr = hasLocal.then((L) => new Promise((res) => {
      const ph = PHOTOS[i], tries = ph.src ? [ph.src] : L ? [local(i), remote(ph.file)] : [remote(ph.file)]; let k = 0;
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
  const title = (ph) => ph.title || ph.file.replace(/_/g, " ").replace(/\.(jpe?g|JPG)$/i, "").replace(/,? ?(May|Dec) \d{4}.*$/, "");

  /* ------------------------------------------------------------ live radar for the captions ------------------------------------------------------------ */
  const radar = {};
  fetch(API + "/radar?limit=40").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
    (d.rows || []).forEach((r) => { const k = r.dest_id + ":" + r.kind; if (!radar[k] || radar[k].score < r.score) radar[k] = r; if (!radar[r.dest_id] || radar[r.dest_id].score < r.score) radar[r.dest_id] = r; });
    items.forEach(tagText);
  }).catch(() => {});
  function tagText(it) {
    const ph = PHOTOS[it.p], r = ph.dest && (radar[ph.dest + ":" + ph.kind] || radar[ph.dest]);
    it.tb.textContent = r ? `${String(it.n + 1).padStart(2, "0")} · ${r.dest} · ${r.product}` : `${String(it.n + 1).padStart(2, "0")} · ${ph.storm ? "demand shock" : (ph.kind || "trip")}`;
    it.ts.textContent = r ? `score ${r.score} · margin ${Math.round(r.margin_pct)}%` : title(ph);
    it.tag.className = "ptag " + (ph.storm ? "m" : r ? "c" : "q");
  }
  function captions(it) {
    if (!it) return; const ph = PHOTOS[it.p];
    credit.textContent = "";
    if (ph.src) credit.appendChild(el("span", null, `📷 ${ph.title} · ${ph.lic}`));
    else { const a = el("a", null, `📷 ${title(ph)} · ${ph.lic} · Wikimedia Commons`); a.href = COMMONS + "File:" + encodeURIComponent(ph.file); a.target = "_blank"; a.rel = "noopener"; credit.appendChild(a); }
    const r = ph.dest && (radar[ph.dest + ":" + ph.kind] || radar[ph.dest]);
    live.textContent = r ? `RADAR · ${r.dest.toUpperCase()} · ${r.product.toUpperCase()} · SCORE ${r.score} · MARGIN ${Math.round(r.margin_pct)}%` : "";
    live.hidden = !r || mode === "ad";
  }

  /* ------------------------------------------------------------ the ring ------------------------------------------------------------ */
  let items = [], W = innerWidth, H = innerHeight, RR = 0, STEP = 36;
  const PERSP = 1000, RAD = Math.PI / 180, cam = { x: 0, y: 0, z: 0, ry: 0, rx: 0 };
  function build(list) {
    world.textContent = "";
    items = list.map((p, n) => {
      const img = el("img"); img.alt = ""; img.draggable = false; img.decoding = "async";
      want(p).then((src) => { img.src = src || drawn(p); });
      const tag = el("figcaption", "ptag"), tb = el("b"), ts = el("span"); tag.append(el("i"), tb, ts);
      const fig = el("figure", "ph"); fig.append(img, tag); fig.style.display = "none"; world.appendChild(fig);
      const it = { fig, tag, tb, ts, p, n, op: 0, shown: false }; tagText(it); return it;
    });
    layout();
  }
  function layout() {   // the photos stand in a ring, facing its centre; the camera travels round the inside
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight; const n = items.length || 10; STEP = 360 / n;
    RR = W * 1.2 * 1.16 * n / (2 * Math.PI);
    items.forEach((it, i) => {
      const a = i * STEP; it.a = a; it.ry = -a; it.x = RR * Math.sin(a * RAD); it.z = -RR * Math.cos(a * RAD); it.y = Math.sin(i * 1.7) * H * 0.06;
      Object.assign(it.fig.style, { width: W * 1.2 + "px", height: H * 1.2 + "px", marginLeft: -W * 0.6 + "px", marginTop: -H * 0.6 + "px", transform: `translate3d(${it.x.toFixed(1)}px,${it.y.toFixed(1)}px,${it.z.toFixed(1)}px) rotateY(${it.ry}deg)` });
      it.ax = W * 0.26; it.ay = -H * 0.3;   // where the wire pins into the photo (the tag dot)
    });
    const dpr = Math.min(1.25, devicePixelRatio || 1); wire.width = W * dpr; wire.height = H * dpr; wg.setTransform(dpr, 0, 0, dpr, 0, 0);
    sizeCv();
  }
  addEventListener("resize", () => { if (items.length) layout(); });
  const at = (ang, r, y) => ({ x: r * Math.sin(ang * RAD), y, z: -r * Math.cos(ang * RAD), ry: -ang, rx: 0 });
  const pose = (i, push = 0, drift = 0) => { const it = items[i]; return Object.assign(at(it.a + drift * 1.1, RR - W * (0.03 + 0.065 * (1 - push)), it.y), { ang: it.a + drift * 1.1 }); };
  const over = () => ({ x: -0.3 * W, y: -3.9 * H, z: 1.6 * RR, ry: 0, rx: -30, ang: 0 });
  const mix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, ry: a.ry + (b.ry - a.ry) * u, rx: a.rx + (b.rx - a.rx) * u });
  function glideRing(i, u) {   // the shortest way round the ring, pulling in towards the centre mid-way so the neighbours show
    const from = pose((i - 1 + items.length) % items.length, 1, 1), to = pose(i, 0, -1); let d = to.ang - from.ang; d = ((d % 360) + 540) % 360 - 180;
    const ang = from.ang + d * u, r = (RR - W * 0.06) - Math.sin(Math.PI * u) * RR * 0.32; return at(ang, r, from.y + (to.y - from.y) * u - Math.sin(Math.PI * u) * H * 0.08);
  }
  function apply() { world.style.transform = `rotateX(${cam.rx.toFixed(3)}deg) rotateY(${(-cam.ry).toFixed(3)}deg) translate3d(${(-cam.x).toFixed(1)}px,${(-cam.y).toFixed(1)}px,${(-cam.z).toFixed(1)}px)`; }
  function depth(it) { const th = -cam.ry * RAD, qx = it.x - cam.x, qz = it.z - cam.z; return { z1: -qx * Math.sin(th) + qz * Math.cos(th), facing: Math.cos((it.ry - cam.ry) * RAD) }; }
  function vis(i, glideDone, all) {
    items.forEach((it, k) => {
      const d = depth(it), hidden = d.z1 > -W * 0.02 || (!all && d.facing < 0.05);
      const near = Math.min(Math.abs(k - i), items.length - Math.abs(k - i));
      const tgt = hidden ? 0 : all ? 0.92 : near === 0 ? 1 : near === 1 ? 0.6 : 0;   // only the photo and its neighbours stay composited
      it.op += (tgt - it.op) * (mode === "loop" ? 0.22 : 0.16);
      const show = it.op >= 0.02; if (show !== it.shown) { it.shown = show; it.fig.style.display = show ? "" : "none"; }
      if (show) { const o = it.op.toFixed(2); if (it._o !== o) { it.fig.style.opacity = o; it._o = o; } }
      it.fig.classList.toggle("on", !all && k === i && glideDone);
    });
  }
  function sample(i, local, glide, fromOver) {   // shot i: glide round the ring from the previous photo, then push in and hold
    const arrive = pose(i, 0, -1), hold = pose(i, 1, 1);
    if (local < glide) { const u = EIO(local / glide); Object.assign(cam, fromOver ? mix(over(), arrive, u) : glideRing(i, u)); }
    else Object.assign(cam, mix(arrive, hold, EIO((local - glide) / (1 - glide))));
    apply(); vis(i, local >= glide * 0.75); drawWire(i, local < glide ? EIO(local / glide) : 1, false);
  }
  function overview(u, from) {   // rise above the ring: the God's-eye view of the whole tour
    const k = from == null ? items.length - 1 : from; Object.assign(cam, mix(pose(k, 1, 1), over(), EIO(u))); apply(); vis(k, false, u > 0.35); drawWire(k, 1, u > 0.35);
  }
  function project(it) {
    const th = -cam.ry * RAD, c = Math.cos(th), sn = Math.sin(th), ax = cam.rx * RAD;
    const rx = it.ry * RAD, px = it.x + it.ax * Math.cos(rx), pz = it.z - it.ax * Math.sin(rx);
    const qx = px - cam.x, qy = it.y + it.ay - cam.y, qz = pz - cam.z;
    const x1 = qx * c + qz * sn, z1 = -qx * sn + qz * c, y2 = qy * Math.cos(ax) - z1 * Math.sin(ax), z2 = qy * Math.sin(ax) + z1 * Math.cos(ax);
    if (z2 > PERSP * 0.9) return null; const f = PERSP / (PERSP - z2); return { x: W / 2 + x1 * f, y: H / 2 + y2 * f, f };
  }
  function drawWire(i, u, all) {   // a charged wire threads every photo the camera has visited; its head rides to the next one
    wg.clearRect(0, 0, W, H);
    const pts = []; for (let k = all ? 0 : Math.max(0, i - 4); k <= Math.min(items.length - 1, i + 1); k++) { const it = items[k]; if (!all && !it.shown && k !== i + 1) continue; const p = project(it); if (p) pts.push(Object.assign(p, { k })); }
    const done = pts.filter((p) => p.k <= i), next = pts.find((p) => p.k === i + 1); if (!done.length) return;
    const gr = wg.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#ffd21f"); gr.addColorStop(0.55, "#ff3d81"); gr.addColorStop(1, "#2ee6f0");
    wg.beginPath(); wg.moveTo(done[0].x, done[0].y);
    for (let n = 1; n < done.length; n++) { const a = done[n - 1], b = done[n]; wg.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - 70, b.x, b.y); }
    if (all && done.length > 2) { const a = done[done.length - 1], b = done[0]; wg.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - 70, b.x, b.y); }
    const lastP = done[done.length - 1]; let hx = lastP.x, hy = lastP.y;
    if (next && u < 1 && !all) { hx = lastP.x + (next.x - lastP.x) * u; hy = lastP.y + (next.y - lastP.y) * u - Math.sin(Math.PI * u) * 70; wg.lineTo(hx, hy); }
    wg.lineCap = wg.lineJoin = "round"; wg.strokeStyle = "rgba(255,210,31,.18)"; wg.lineWidth = 12; wg.stroke(); wg.strokeStyle = gr; wg.lineWidth = 3; wg.stroke();
    done.forEach((p) => { wg.fillStyle = "#fffbe6"; wg.beginPath(); wg.arc(p.x, p.y, 3.5 * Math.min(1.4, p.f), 0, 7); wg.fill(); });
    wg.fillStyle = "rgba(255,210,31,.22)"; wg.beginPath(); wg.arc(hx, hy, 16, 0, 7); wg.fill(); wg.fillStyle = "#ffd21f"; wg.beginPath(); wg.arc(hx, hy, 6, 0, 7); wg.fill();
  }

  /* ------------------------------------------------------------ lightning: the STOCKSHOCK cut, at most one flash a second ------------------------------------------------------------ */
  const CW = () => cv.clientWidth, CH = () => cv.clientHeight;
  function sizeCv() { const d = Math.min(devicePixelRatio || 1, 1.25); cv.width = Math.max(1, CW() * d); cv.height = Math.max(1, CH() * d); g.setTransform(d, 0, 0, d, 0, 0); }
  function boltPath(x0, y1 = CH() + 10) { const pts = [[x0, -10]]; let x = x0, y = -10; while (y < y1) { y += CH() / 26; x += (Math.random() - 0.5) * CW() * 0.06; pts.push([x, y]); } return pts; }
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
    (function up(n) { const k = Math.min(1, (n - t0) / 850), e = 1 - Math.pow(1 - k, 3);
      nodes[0].textContent = fmt(statVals[0] * e); nodes[1].textContent = fmt(statVals[1] * e); nodes[2].textContent = "<" + Math.max(1, Math.round(statVals[2] * e)) + "s";
      if (k < 1 && stats.classList.contains("in")) requestAnimationFrame(up); })(t0);
  }
  function endcard() {
    if (SND) SND.endcard();
    showWord(""); stats.classList.remove("in"); endCard.hidden = false; endCard.classList.remove("go"); void endCard.offsetWidth; endCard.classList.add("go");
    setTimeout(() => { if (mode !== "ad") return; const w = endCard.querySelector(".re-word"); const r = w ? w.getBoundingClientRect() : { left: CW() / 2, top: CH() / 2, width: 0, height: 0 }; strike(r.left + r.width * 0.62, r.top + r.height * 0.5); }, 1700);
  }

  /* ------------------------------------------------------------ the clock ------------------------------------------------------------ */
  let mode = "ad", t0 = 0, curShot = -1, curWord = -1, slamOn = false, endOn = false, lastCap = -1, lastF = 0;
  const P = { x: innerWidth / 2, y: innerHeight / 2 };
  function frame(now) {
    requestAnimationFrame(frame);
    // fade the reel as the hero scrolls away; scrolling during the ad skips it
    const p = Math.min(1, scrollY / (innerHeight * 0.9)), op = 1 - Math.max(0, Math.min(1, (p - 0.15) / 0.6));
    if (op !== frame.op) { frame.op = op; root.style.opacity = op.toFixed(3); const v = op > 0.01; root.style.visibility = v ? "visible" : "hidden"; document.body.classList.toggle("reel-off", !v); const hud = D("reelHud"); hud.style.opacity = Math.max(0, 1 - p * 2.4).toFixed(3); hud.style.visibility = p > 0.42 ? "hidden" : "visible"; }
    window.SS_REEL_COVER = op >= 0.99;
    if (p > 0.05 && mode === "ad") finishAd(true);
    if (op <= 0.01 || document.hidden || !items.length) { if (mode === "loop") t0 += now - (frame.last || now); frame.last = now; return; }   // off screen: the tour pauses where it is
    if (mode === "loop" && now - lastF < (LITE ? 40 : 33)) { frame.last = now; return; }   // behind the hero, 25–30 fps is plenty
    frame.last = now; lastF = now;
    if (FINE && !REDUCED && glow) glow.style.transform = `translate(${P.x - 260}px, ${P.y - 260}px)`;
    try {
      const tt = (now - t0) / 1000;
      if (mode === "ad") {
        if (tt >= HERO_AT) return finishAd(false);
        if (tt < SLAM_AT) {
          const i = Math.min(N - 1, Math.floor(tt / SHOT)), local = (tt - i * SHOT) / SHOT, glide = TRANS / SHOT;
          if (i !== curShot) { curShot = i; const c = AD[i].cut; if (SND && c !== "cut") SND.cut(c); if (c === "bolt") strike(); captions(items[i]); }
          sample(i, local, glide, i === 0);
          if (local >= glide * 0.55 && curWord !== i) { curWord = i; showWord([].concat(AD[i].w).map((k) => t(k)).join(" ")); }
        } else {
          overview(Math.min(1, (tt - SLAM_AT) / (BT * 4)));
          if (!slamOn) { slamOn = true; showWord(""); stats.classList.add("in"); countStats(); }
          if (tt >= END_AT && !endOn) { endOn = true; endcard(); }
        }
      } else if (REDUCED) {
        const k = Math.floor(tt / PER) % items.length; if (k !== lastCap) { lastCap = k; captions(items[k]); } sample(k, 1, 0.3);
      } else {   // the hero loop: photo 0..n-1, then the God's-eye view, then back in to photo 0 — one continuous camera
        const n = items.length, cyc = tt / PER, k = Math.floor(cyc) % (n + 1), local = cyc - Math.floor(cyc);
        if (k < n) { sample(k, local, 0.3, k === 0); if (k !== lastCap) { lastCap = k; captions(items[k]); } }
        else overview(EIO(Math.min(1, local / 0.55)));
      }
    } catch (e) { console.warn("[ring]", e); }
  }
  function toLoop() {
    mode = "loop"; build(LOOP_P); lastCap = -1;
    t0 = performance.now() - PER * items.length * 1000;   // start at the God's-eye view and glide down into the first photo
  }
  function finishAd(fast) {
    if (mode !== "ad") return;
    try { sessionStorage.setItem("ss_ad_seen", "1"); } catch (e) {}
    showWord(""); endCard.classList.add("out"); setTimeout(() => { endCard.hidden = true; endCard.classList.remove("out", "go"); }, fast ? 0 : 700);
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
  document.addEventListener("pointerdown", (e) => { if (mode === "ad" && !e.target.closest(".reel-skip, select, .reel-credit a")) soundOn(); }, true);
  addEventListener("keydown", (e) => { if (mode !== "ad") return; if (e.key === "Escape") finishAd(true); else if (!e.metaKey && !e.ctrlKey && e.key !== "Tab") soundOn(); });
  addEventListener("ss:lang", () => { if (mode === "ad" && curWord >= 0) { wordShown = ""; showWord([].concat(AD[curWord].w).map((k) => t(k)).join(" ")); } });

  /* ------------------------------------------------------------ go ------------------------------------------------------------ */
  let seen = false; try { seen = sessionStorage.getItem("ss_ad_seen") === "1" && !/[?&]ad=1/.test(location.search); } catch (e) {}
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
  window.SS_REEL = { skip: () => finishAd(true), get mode() { return mode; }, photos: PHOTOS };
})();
