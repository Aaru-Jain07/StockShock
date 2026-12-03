/* The STOCKSHOCK signature element: a SHOCK METER.
   STOCK + SHOCK = an analogue voltmeter whose needle is a demand shock. Your cursor's x position across the page
   swings it from −30% to +30%; the needle is spring-loaded, arcs crackle off its tip on big shocks, the logo bolt
   charges with it, and the readout is the engine's own stress test (profit of the STOCKSHOCK plan vs today's rule
   at that shock), not decoration. Own rAF loop, paused when hidden; reduced-motion = no spring, no arcs. */
(function () {
  const cv = document.getElementById("meterCv"); if (!cv) return;
  const g = cv.getContext("2d"), DPR = Math.min(devicePixelRatio || 1, 2);
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const $ = (id) => document.getElementById(id);
  const t = (k) => (window.I18N ? I18N.t(k) : k);
  function inr(x, signed) { const s = x < 0 ? "−" : signed ? "+" : "", a = Math.abs(x); return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(1)} L` : `${s}₹${Math.round(a).toLocaleString("en-IN")}`; }
  let W = 0, H = 0;
  const size = () => { const r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * DPR; cv.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener("resize", size);

  // stress curve: shock % -> profit for both plans (from the engine; offline fallback is labelled)
  let curve = null, live = false;
  const fallback = () => ({ pts: [-30, -15, 0, 15, 30], ss: [9.1e5, 1.55e6, 2.1e6, 2.42e6, 2.6e6], td: [-2.2e6, -9e5, 3e5, 1.2e6, 1.9e6] });
  fetch(API + "/plan?dest=goa&kinds=hotel&weeks=8").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
    curve = { pts: d.stress.map((s) => s.shock_pct), ss: d.stress.map((s) => s.stockshock), td: d.stress.map((s) => s.today) }; live = true; label();
  }).catch(() => { curve = fallback(); live = false; label(); });
  function label() { const s = $("meterSrc"); if (s) { s.textContent = t(live ? "meter.live" : "meter.sim") + " · GOA · HOTELS"; s.classList.toggle("sim", !live); } }
  addEventListener("ss:lang", label);
  const lerpCurve = (arr, x) => { const p = curve.pts; if (x <= p[0]) return arr[0]; for (let i = 0; i < p.length - 1; i++) if (x <= p[i + 1]) { const k = (x - p[i]) / (p[i + 1] - p[i]); return arr[i] + (arr[i + 1] - arr[i]) * k; } return arr[arr.length - 1]; };

  // needle physics: target from pointer x; spring + damping gives a real analogue overshoot
  const st = { a: 0, v: 0, target: 0, idle: 0, last: performance.now(), arcT: 0 };
  addEventListener("pointermove", (e) => { st.target = Math.max(-30, Math.min(30, (e.clientX / innerWidth * 2 - 1) * 34)); st.idle = 0; }, { passive: true });
  const card = cv.closest(".meter");
  if (card) card.addEventListener("click", () => { st.v += (Math.random() < 0.5 ? -1 : 1) * 160; window.dispatchEvent(new CustomEvent("ss:meter", { detail: { kind: "kick" } })); });

  const A0 = Math.PI * 1.08, A1 = Math.PI * 1.92;        // dial sweep (radians, canvas angle)
  const ang = (s) => A0 + (s + 30) / 60 * (A1 - A0);
  function bolt(x1, y1, x2, y2, depth) {
    if (depth === 0) { g.lineTo(x2, y2); return; }
    const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * Math.hypot(x2 - x1, y2 - y1) * 0.35, my = (y1 + y2) / 2 + (Math.random() - 0.5) * Math.hypot(x2 - x1, y2 - y1) * 0.35;
    bolt(x1, y1, mx, my, depth - 1); bolt(mx, my, x2, y2, depth - 1);
  }
  let lastOut = "", visible = true, drawnA = 1e9;
  if ("IntersectionObserver" in window) new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(cv);
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !W || !visible) { st.last = now; return; }
    const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now; st.idle += dt;
    if (!FINE && st.idle > 1.5) st.target = Math.sin(now / 1400) * 24;          // touch devices: the meter breathes on its own
    if (REDUCED) { st.a = st.target; st.v = 0; } else { st.v += (st.target - st.a) * 90 * dt; st.v *= Math.pow(0.012, dt); st.a += st.v * dt; }
    const s = Math.max(-36, Math.min(36, st.a)), mag = Math.min(1, Math.abs(s) / 30);
    // settled and no arcs: the last frame is still correct, skip the redraw
    if (Math.abs(s - drawnA) < 0.02 && Math.abs(st.v) < 0.02 && mag <= 0.62 && curve && lastOut) return;
    drawnA = s;
    const ms = mag.toFixed(2); if (ms !== frame.ms) { frame.ms = ms; document.documentElement.style.setProperty("--shock", ms); }

    const cx = W / 2, cy = H * 0.9, R = Math.min(W * 0.44, H * 0.8);
    g.clearRect(0, 0, W, H);
    // coloured band: cyan (demand falls) -> volt (forecast) -> pink (demand spikes)
    const grad = g.createLinearGradient(cx - R, 0, cx + R, 0); grad.addColorStop(0, "#2ee6f0"); grad.addColorStop(0.5, "#ffd21f"); grad.addColorStop(1, "#ff3d81");
    g.lineCap = "round"; g.lineWidth = 6; g.strokeStyle = grad; g.globalAlpha = 0.9;
    g.beginPath(); g.arc(cx, cy, R, A0, A1); g.stroke(); g.globalAlpha = 1;
    // ticks every 5%, labels every 15%
    g.font = "600 9px 'IBM Plex Mono', monospace"; g.textAlign = "center"; g.fillStyle = "rgba(237,234,255,.55)";
    for (let p = -30; p <= 30; p += 5) {
      const a = ang(p), major = p % 15 === 0, r1 = R - 10, r2 = R - (major ? 22 : 16);
      g.strokeStyle = major ? "rgba(237,234,255,.8)" : "rgba(237,234,255,.3)"; g.lineWidth = major ? 1.6 : 1;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
      if (major) g.fillText((p > 0 ? "+" : "") + p + "%", cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34) + 3);
    }
    // needle
    const a = ang(s), tipX = cx + Math.cos(a) * (R - 6), tipY = cy + Math.sin(a) * (R - 6);
    const col = s < -2 ? "#2ee6f0" : s > 2 ? "#ff3d81" : "#ffd21f";
    g.shadowColor = col; g.shadowBlur = 4 + mag * 8; g.strokeStyle = col; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(tipX, tipY); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = "#07060f"; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    // arcs off the tip on big shocks
    if (!REDUCED && mag > 0.62) {
      st.arcT -= dt;
      if (st.arcT <= 0) { st.arcT = 0.05 + Math.random() * 0.12 * (1.4 - mag); if (Math.random() < 0.35) window.dispatchEvent(new CustomEvent("ss:meter", { detail: { kind: "arc", k: mag } })); }
      g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.1; g.shadowColor = col; g.shadowBlur = 6;
      for (let i = 0; i < 2; i++) {
        const b = a + (Math.random() - 0.5) * 0.5, ex = cx + Math.cos(b) * (R + 8), ey = cy + Math.sin(b) * (R + 8);
        g.beginPath(); g.moveTo(tipX, tipY); bolt(tipX, tipY, ex, ey, 3); g.stroke();
      }
      g.shadowBlur = 0;
    }
    // readout from the engine's stress test
    if (curve) {
      const sh = Math.max(-30, Math.min(30, s)), ss = lerpCurve(curve.ss, sh), td = lerpCurve(curve.td, sh);
      const out = `${Math.round(sh)}|${Math.round(ss / 1e4)}|${Math.round(td / 1e4)}`;
      if (out !== lastOut) {
        lastOut = out;
        $("meterDemand").textContent = (sh > 0 ? "+" : sh < 0 ? "−" : "") + Math.abs(Math.round(sh)) + "%";
        $("meterSS").textContent = inr(ss); $("meterTD").textContent = inr(td);
        $("meterSS").classList.toggle("neg", ss < 0); $("meterTD").classList.toggle("neg", td < 0);
        $("meterGap").textContent = inr(ss - td, true);
      }
    }
  }
  requestAnimationFrame(frame);
})();
