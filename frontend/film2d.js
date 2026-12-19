/* STOCKSHOCK · film2d.js
   The no-WebGL film: when the browser has no WebGL (old GPUs, locked-down laptops, some headless browsers), the landing
   still gets its Earth. A canvas-2D dot-matrix globe (same land dots and 3,200 city lights as the command centre) turns
   behind the acts, route arcs fly out of India's hubs, and the globe glides to a new spot for each act as you scroll.
   One ~30 fps timer loop, paused when the tab is hidden; reduced motion keeps it still. */
(function () {
  "use strict";
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const HUBS = [[28.56, 77.1], [19.09, 72.87], [13.2, 77.7]];
  // where the globe sits in each act: centre x, centre y (fractions of the viewport), radius (fraction of the shorter side)
  const KEYS = [[0.74, 0.56, 0.46], [0.22, 0.52, 0.40], [0.80, 0.42, 0.34], [0.18, 0.60, 0.44], [0.78, 0.58, 0.38], [0.24, 0.46, 0.42], [0.50, 0.72, 0.52]];
  const ease = (t) => t * t * (3 - 2 * t);

  window.Film2D = async function (host, opts) {
    opts = opts || {};
    const c = document.createElement("canvas");
    c.className = "gl gl2d"; c.setAttribute("aria-hidden", "true");
    c.style.background = "transparent";
    host.parentNode.insertBefore(c, host.nextSibling);
    const g = c.getContext("2d");
    if (!g) { c.remove(); return false; }
    let dots = [], lights = [], top = [];
    try {
      [dots, top] = await Promise.all([fetch("data/globe.json").then((r) => r.json()), fetch("data/top.json").then((r) => r.json())]);
      lights = top.slice(0, 900).map((t) => [t[3], t[4], t[5]]);
    } catch (e) { c.remove(); return false; }

    let W = 0, H = 0, dpr = 1;
    const size = () => { dpr = Math.min(devicePixelRatio || 1, 1.5); W = c.width = Math.round(innerWidth * dpr); H = c.height = Math.round(innerHeight * dpr); };
    size(); addEventListener("resize", size);

    const acts = () => Array.from(document.querySelectorAll('[id^="act-"]')).map((el) => el.getBoundingClientRect().top + scrollY);
    let tops = acts(); addEventListener("resize", () => (tops = acts())); setTimeout(() => (tops = acts()), 1500);
    const pose = () => {   // blend the two act keyframes around the middle of the viewport (or hold a fixed pose)
      if (opts.key) return opts.key.slice();
      const y = scrollY + innerHeight * 0.5; let i = 0;
      while (i < tops.length - 1 && y >= tops[i + 1]) i++;
      const a = tops[i] ?? 0, b = tops[i + 1] ?? a + innerHeight, f = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 0;
      const k0 = KEYS[Math.min(i, KEYS.length - 1)], k1 = KEYS[Math.min(i + 1, KEYS.length - 1)], e = ease(Math.min(1, Math.max(0, (f - 0.55) / 0.45)));
      return k0.map((v, j) => v + (k1[j] - v) * e);
    };

    let rot = -78, tilt = -14, mx = 0, my = 0, cur = null, boost = 0;
    addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
    const proj = (lat, lon, R, cx, cy, tl) => {
      const l = (lon + rot) * Math.PI / 180, p = lat * Math.PI / 180, t = tl * Math.PI / 180;
      const x = Math.cos(p) * Math.sin(l), y0 = Math.sin(p), z0 = Math.cos(p) * Math.cos(l);
      return [cx + R * x, cy - R * (y0 * Math.cos(t) - z0 * Math.sin(t)), y0 * Math.sin(t) + z0 * Math.cos(t)];
    };
    const slerp = (a, b, t) => {
      const v = (la, lo) => { la *= Math.PI / 180; lo *= Math.PI / 180; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; };
      const A = v(...a), B = v(...b), d = Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])) || 1e-6, s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d);
      const w = [A[0] * s1 + B[0] * s2, A[1] * s1 + B[1] * s2, A[2] * s1 + B[2] * s2];
      return [Math.asin(w[2]) * 180 / Math.PI, Math.atan2(w[1], w[0]) * 180 / Math.PI, Math.sin(Math.PI * t) * d];
    };
    const newArc = () => { const h = HUBS[(Math.random() * 3) | 0], d = top[(Math.random() * Math.min(220, top.length)) | 0]; return { a: h, b: [d[3], d[4]], t: 0, sp: 0.005 + Math.random() * 0.005 }; };
    const arcs = Array.from({ length: 12 }, () => ({ ...newArc(), t: Math.random() }));

    // on the landing, the globe stays out of the hero (behind the photos) and its cities and routes appear as you scroll
    const reveal = () => {
      if (opts.key) return [1, 1];
      const H = innerHeight, max = Math.max(1, document.documentElement.scrollHeight - H);
      return [Math.min(1, Math.max(0, (scrollY - H * 0.3) / (H * 0.55))), Math.min(1, scrollY / max * 1.4)];
    };
    function draw(now) {
      const [fade, pg] = reveal();
      if (fade <= 0) { if (c._drawn) { g.clearRect(0, 0, W, H); c._drawn = false; } return; }
      c._drawn = true;
      const p = pose();
      cur = cur ? cur.map((v, j) => v + (p[j] - v) * 0.08) : p;          // glide, never jump, between acts
      const S = Math.min(W, H), R = cur[2] * S, cx = cur[0] * W + mx * 26 * dpr, cy = cur[1] * H + my * 18 * dpr, tl = tilt + my * 8;
      if (!REDUCED) rot += 0.06 + boost * 0.9;
      boost = Math.max(0, boost - 0.05);
      g.clearRect(0, 0, W, H);
      // halo, then the sphere
      const halo = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.35); halo.addColorStop(0, `rgba(157,123,255,${0.2 + boost * 0.35})`); halo.addColorStop(1, "rgba(157,123,255,0)");
      g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 1.35, 0, 7); g.fill();
      const sph = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R); sph.addColorStop(0, "#1f1846"); sph.addColorStop(1, "#08061a");
      g.fillStyle = sph; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
      g.strokeStyle = "rgba(46,230,240,.35)"; g.lineWidth = 1.2 * dpr; g.stroke();
      // graticule
      g.strokeStyle = "rgba(157,123,255,.10)"; g.lineWidth = 1 * dpr;
      for (let lo = -180; lo < 180; lo += 30) { g.beginPath(); let on = false; for (let la = -90; la <= 90; la += 6) { const [x, y, z] = proj(la, lo, R, cx, cy, tl); if (z <= 0) { on = false; continue; } on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } g.stroke(); }
      // land dots in depth bands
      const bands = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], ds = Math.max(1.4, R / 190) * dpr;
      for (const [la, lo] of dots) { const [x, y, z] = proj(la, lo, R, cx, cy, tl); if (z > 0) bands[Math.min(3, (z * 4) | 0)].rect(x - ds / 2, y - ds / 2, ds, ds); }
      bands.forEach((b, i) => { g.fillStyle = `rgba(157,123,255,${0.20 + i * 0.17})`; g.fill(b); });
      // city lights
      const lp = new Path2D();
      const nLights = Math.round(lights.length * pg);
      for (let li = 0; li < nLights; li++) { const [la, lo, pop] = lights[li]; const [x, y, z] = proj(la, lo, R, cx, cy, tl); if (z > 0.06) { const r = (pop > 5e6 ? 2.4 : pop > 1e6 ? 1.7 : 1.1) * dpr; lp.moveTo(x + r, y); lp.arc(x, y, r, 0, 7); } }
      g.fillStyle = "rgba(255,210,31,.85)"; g.fill(lp);
      // route arcs out of India's hubs, with a bright travelling head
      for (const a of arcs.slice(0, Math.ceil(arcs.length * Math.min(1, pg * 1.2)))) {
        a.t += REDUCED ? 0 : a.sp; if (a.t > 1.3) Object.assign(a, newArc());
        const head = Math.min(a.t, 1), tail = Math.max(0, a.t - 0.35);
        g.beginPath(); let on = false, hx = null, hy = null;
        for (let k = 0; k <= 30; k++) { const [la, lo, h] = slerp(a.a, a.b, tail + (head - tail) * (k / 30)), [x, y, z] = proj(la, lo, R * (1 + h * 0.2), cx, cy, tl); if (z <= 0) { on = false; continue; } on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; hx = x; hy = y; }
        const gr = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, "#2ee6f0"); gr.addColorStop(1, "#ff3d81");
        g.strokeStyle = gr; g.lineWidth = 1.6 * dpr; g.stroke();
        if (hx != null && a.t <= 1) { g.fillStyle = "#fff6c2"; g.beginPath(); g.arc(hx, hy, 2.2 * dpr, 0, 7); g.fill(); }
      }
      // hub beacons
      const pulse = REDUCED ? 0.5 : (now / 1400) % 1;
      for (const h of HUBS) { const [x, y, z] = proj(h[0], h[1], R, cx, cy, tl); if (z <= 0) continue; g.strokeStyle = `rgba(255,210,31,${1 - pulse})`; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(x, y, (3 + pulse * 14) * dpr, 0, 7); g.stroke(); g.fillStyle = "#ffd21f"; g.beginPath(); g.arc(x, y, 3 * dpr, 0, 7); g.fill(); }
    }
    // a timer, not rAF: some browsers throttle rAF hard when there is no GPU, and this is exactly that case
    if (REDUCED) { draw(0); let q = 0; addEventListener("scroll", () => { clearTimeout(q); q = setTimeout(() => draw(0), 60); }, { passive: true }); }
    else setInterval(() => { if (!document.hidden) draw(performance.now()); }, 33);
    document.body.classList.add("gl2d-on");
    // a handle: pulse() gives the globe a short spin and a brighter halo (the sign-in page calls it on every keystroke)
    return { pulse() { boost = 1; if (REDUCED) draw(0); } };
  };
})();
