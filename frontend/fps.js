/* STOCKSHOCK frame-rate check. Off unless the address has ?fps=1 (it then stays on for this tab).
   Shows live frames per second, the average, the 1% low and long frames, and a "Scroll test" that scrolls the whole
   page in ~12 s and reports the result, so anyone can measure smoothness on their own machine and browser.
   Read-only: it draws one small box and never changes the page's state. */
(function () {
  const q = new URLSearchParams(location.search);
  if (q.get("fps") === "0") { try { sessionStorage.removeItem("ss-fps"); } catch (e) {} return; }
  let on = q.get("fps") === "1";
  try { if (on) sessionStorage.setItem("ss-fps", "1"); else on = sessionStorage.getItem("ss-fps") === "1"; } catch (e) {}
  if (!on) return;

  const box = document.createElement("div");
  box.setAttribute("role", "status");
  box.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483000;min-width:220px;padding:10px 12px;" +
    "background:rgba(8,7,18,.92);border:1px solid #ffd23f;color:#f2efe6;font:500 11px/1.5 'IBM Plex Mono',monospace;" +
    "letter-spacing:.04em;box-shadow:4px 4px 0 rgba(255,210,63,.35);pointer-events:auto";
  const out = document.createElement("div");
  const btn = document.createElement("button");
  btn.type = "button"; btn.textContent = "Scroll test";
  btn.style.cssText = "margin-top:8px;padding:5px 10px;background:#ffd23f;color:#0b0918;border:0;font:600 11px 'IBM Plex Mono',monospace;cursor:pointer";
  const res = document.createElement("div");
  res.style.cssText = "margin-top:6px;color:#3ee8a4;white-space:pre-line";
  box.append(out, btn, res);

  const gl = () => {
    try {
      const c = document.createElement("canvas"); const g = c.getContext("webgl2") || c.getContext("webgl");
      if (!g) return "none (2D fallback)";
      const ext = g.getExtension("WEBGL_debug_renderer_info");
      return ext ? String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 40) : "available";
    } catch (e) { return "none (2D fallback)"; }
  };
  const GPU = gl();

  const times = []; let last = performance.now(), rec = null;
  const stats = (arr) => {
    if (!arr.length) return { avg: 0, low: 0, long: 0, n: 0 };
    const total = arr.reduce((a, b) => a + b, 0), sorted = [...arr].sort((a, b) => b - a);
    const worst = sorted.slice(0, Math.max(1, Math.floor(arr.length / 100)));
    return { avg: 1000 / (total / arr.length), low: 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length),
             long: arr.filter((d) => d > 50).length, n: arr.length };
  };
  function tick(now) {
    const d = now - last; last = now;
    if (d < 1000) { times.push(d); if (times.length > 240) times.shift(); if (rec) rec.push(d); }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  setInterval(() => {
    const s = stats(times.slice(-120));
    out.textContent = `FPS ${s.avg.toFixed(0)} · 1% low ${s.low.toFixed(0)}\nlong frames (>50 ms) ${s.long} of last ${s.n}\nWebGL: ${GPU}\n${innerWidth}×${innerHeight} @${devicePixelRatio}x`;
    out.style.whiteSpace = "pre-line";
  }, 500);

  btn.addEventListener("click", () => {
    if (rec) return;
    const H = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - innerHeight;
    if (H <= 0) { res.textContent = "This page does not scroll; the numbers above are the idle frame rate."; return; }
    btn.disabled = true; res.textContent = "Scrolling… keep this tab in front";
    window.scrollTo(0, 0); rec = [];
    const T = 12000, t0 = performance.now();
    (function step(now) {
      const f = Math.min(1, (now - t0) / T);
      window.scrollTo(0, H * f);
      if (f < 1) return requestAnimationFrame(step);
      const s = stats(rec); rec = null; btn.disabled = false;
      const verdict = s.avg >= 50 && s.low >= 25 ? "smooth" : s.avg >= 30 ? "usable, some stutter" : "slow on this machine";
      res.textContent = `Scroll test: ${s.avg.toFixed(1)} fps average, ${s.low.toFixed(1)} fps 1% low, ${s.long} long frames of ${s.n} → ${verdict}`;
      try { console.info("[STOCKSHOCK fps]", { page: location.pathname, avg: +s.avg.toFixed(1), low1: +s.low.toFixed(1), long: s.long, frames: s.n, webgl: GPU, viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}` }); } catch (e) {}
    })(t0);
  });

  const mount = () => document.body.appendChild(box);
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
