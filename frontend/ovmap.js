/* STOCKSHOCK overview: LIVE OPPORTUNITY MAP (v14: the world atlas).
   12+ cities on every continent plus every place searched in any module (/api/atlas), re-scored daily: the weekly radar
   x today's buy-price index (and the live FX move). Continent filter, "add any place" search, today's movers.
   A dot-matrix world (Natural Earth land mask) with every pick plotted where it is, sized by today's score,
   coloured by product, with supply arcs flowing from its Indian hub. A scan line sweeps the planet and pings each
   pick as it passes; the cursor lights the map and hovering a city opens its evidence; click to plan it.
   Beside it: the ranked list and a deterministic "today's brief" built only from engine numbers.
   Own rAF loop that runs only while Overview is on screen; static layers are cached; XSS-safe text. */
(function () {
  const host = document.getElementById("ovMap"); if (!host) return;
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t = (k, v) => (window.I18N ? I18N.t(k, v) : k);
  const $ = (s, el = document) => el.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SND = () => window.SS_SND || { tick() {}, chime() {} };
  const KCOL = { hotel: "#9d7bff", flight: "#ffd21f", activity: "#ff3d81", transfer: "#2ee6f0" };
  const KMOD = { hotel: "hotels", flight: "flights", activity: "experiences", transfer: "experiences" };
  const KICO = { hotel: "🏨", flight: "✈", activity: "🎟", transfer: "🚐" };
  const LAT0 = 76, LAT1 = -56;
  const cv = $("#ovMapCv"), g = cv.getContext("2d"), tip = $("#ovTip"), list = $("#ovRank"), brief = $("#ovBrief");
  const base = document.createElement("canvas"), bg = base.getContext("2d");
  let W = 0, H = 0, DPR = 1, land = null, all = [], picks = [], hover = -1, live = false, alive = false, scan = 0, last = performance.now(), mx = -1, my = -1, raf = 0;
  let atlas = null, cont = "ALL", loadedAt = 0, flashId = null;
  const CONT_KEY = { ALL: "ov.c.all", AS: "ov.c.as", EU: "ov.c.eu", AF: "ov.c.af", NA: "ov.c.na", SA: "ov.c.sa", OC: "ov.c.oc" };
  const fmtD = (iso) => { try { return new Date(iso + "T00:00:00").toLocaleDateString(I18N && I18N.lang ? I18N.lang : "en", { day: "2-digit", month: "short" }); } catch (e) { return iso; } };

  const proj = (lat, lon) => [((lon + 180) / 360) * W, ((LAT0 - lat) / (LAT0 - LAT1)) * H];
  function size() {
    const r = cv.getBoundingClientRect(); if (!r.width) return false;
    DPR = Math.min(devicePixelRatio || 1, 1.75); W = r.width; H = r.height;
    cv.width = base.width = Math.round(W * DPR); cv.height = base.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0); bg.setTransform(DPR, 0, 0, DPR, 0, 0); paintBase(); return true;
  }
  /* static layer: graticule + dot-matrix continents, drawn once per resize */
  function paintBase() {
    bg.clearRect(0, 0, W, H);
    bg.strokeStyle = "rgba(157,123,255,.08)"; bg.lineWidth = 1;
    for (let lon = -150; lon <= 180; lon += 30) { const [x] = proj(0, lon); bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, H); bg.stroke(); }
    for (let lat = -30; lat <= 60; lat += 30) { const [, y] = proj(lat, 0); bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke(); }
    if (!land) return;
    const step = Math.max(4, W / 210), lw = land.width, lh = land.height, dat = land.data;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      const lon = (x / W) * 360 - 180, lat = LAT0 - (y / H) * (LAT0 - LAT1);
      const u = Math.floor(((lon + 180) / 360) * lw), v = Math.floor(((90 - lat) / 180) * lh), i = (v * lw + u) * 4;
      if (dat[i] > 110) { const coast = dat[i + 1] / 255; bg.fillStyle = `rgba(${Math.round(110 + coast * 60)},${Math.round(98 + coast * 120)},${Math.round(200 + coast * 40)},${(0.42 + coast * 0.4).toFixed(2)})`; bg.fillRect(x - 1.1, y - 1.1, 2.2, 2.2); }
    }
  }
  function loadLand() {
    return new Promise((res) => { const im = new Image(); im.onload = () => { const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0); land = x.getImageData(0, 0, c.width, c.height); res(); }; im.onerror = res; im.src = "data/land.png"; });
  }
  // v17: today's map is kept in localStorage, so the Overview paints it at once and a quiet fetch refreshes it
  const DAYK = new Date().toDateString(), SK = "ssc:ovatlas";
  function useAtlas(a) {
    atlas = a; loadedAt = Date.now();
    all = atlas.picks.map((p) => ({ d: { ...p }, top: p.top, rows: p.rows, score: p.score, ping: 0, phase: Math.random(), searched: p.searched }));
    live = true; renderConts(); applyFilter();
  }
  async function loadData() {
    const getJ = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject()));
    let had = false;
    try { const c = JSON.parse(localStorage.getItem(SK) || "null"); if (c && c.d === DAYK && c.v && c.v.picks) { useAtlas(c.v); had = true; } } catch (e) {}
    try {
      const a = await getJ(API + "/atlas");
      useAtlas(a);
      try { localStorage.setItem(SK, JSON.stringify({ d: DAYK, v: a })); } catch (e) {}
    } catch (e) {
      if (had) return;
      live = false; all = picks = [];
      $("#ovMapSrc").textContent = "ENGINE OFFLINE · MAP SHOWS LAND ONLY"; renderSide(null);
    }
  }
  function applyFilter() { picks = all.filter((p) => cont === "ALL" || p.d.continent === cont); hover = -1; showTip(-1); renderSide(atlas); }
  function renderConts() {
    const box = $("#ovConts"); if (!box || !atlas) return; box.textContent = "";
    ["ALL", ...Object.keys(CONT_KEY).filter((k) => k !== "ALL" && atlas.counts[k])].forEach((k) => {
      const b = el("button", "ovc"); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(k === cont));
      b.append(el("span", null, t(CONT_KEY[k])), el("em", null, String(k === "ALL" ? all.length : atlas.counts[k])));
      b.addEventListener("click", () => { cont = k; [...box.children].forEach((x) => x.setAttribute("aria-selected", String(x === b))); SND().tick(0.7); applyFilter(); });
      box.appendChild(b);
    });
  }
  /* ranked list + deterministic brief (numbers only from the engine response) */
  function renderSide(A) {
    list.textContent = "";
    picks.slice(0, 7).forEach((p, i) => {
      const r = p.top, b = el("button", "ovr"); b.type = "button"; b.dataset.i = i;
      const bar = el("i"); bar.style.setProperty("--w", p.score + "%"); bar.style.setProperty("--c", KCOL[r.kind] || "#ffd21f");
      const ch = r.fare_change_pct, chip = el("span", "ovr-ch " + (ch < 0 ? "dn" : ch > 0 ? "up" : ""), (ch > 0 ? "▲ +" : ch < 0 ? "▼ " : "• ") + ch + "%");
      chip.title = t("ov.fareTip");
      b.append(el("span", "ovr-k", KICO[r.kind] || "•"), el("b", null, p.d.name + (p.searched ? " ◎" : "")), el("small", null, `${r.product} · ${p.d.continent_name}`), el("em", null, String(p.score)), chip, bar);
      b.addEventListener("pointerenter", () => { hover = i; }); b.addEventListener("pointerleave", () => { hover = -1; }); b.addEventListener("click", () => open(p));
      list.appendChild(b);
    });
    const day = $("#ovDay");
    if (!A) { brief.textContent = t("v.apiDown"); if (day) day.textContent = ""; return; }
    const top = picks[0], hot = picks.filter((p) => p.score >= 70).length, cheap = picks.filter((p) => p.top.fare_change_pct < 0).length;
    const scope = cont === "ALL" ? t("ov.c.world") : t(CONT_KEY[cont]);
    brief.textContent = top
      ? `${fmtD(A.date)} · ${scope}: ${picks.length} cities scored (${A.scanned} on the atlas, ${A.searched.length} added by searches). ${hot} score 70+; ${cheap} are cheaper to buy today than yesterday. ` +
        `Strongest call: ${top.top.product} in ${top.d.name} (score ${top.score}, margin ${Math.round(top.top.margin_pct)}%, buy-price index ${top.top.fare_idx.toFixed(3)}, best week ${top.top.best_week}) because ${top.top.why.join(" and ") || "steady demand"}. ` +
        `Biggest drop today: ${A.movers[0] ? `${A.movers[0].name} (${A.movers[0].fare_change_pct}%)` : "none"}.`
      : t("ov.none");
    $("#ovMapSrc").textContent = `${fmtD(A.date)} · ${A.scanned} ${t("ov.cities")} · FX ${A.fx === "live" ? "LIVE" : "OFFLINE"} · ${A.seconds}s`;
    $("#ovRankN").textContent = `${scope} · ${picks.length}`;
    if (day) { day.textContent = ""; day.append(el("span", "ovday-k", t("ov.movers"))); A.movers.forEach((m) => { const x = el("button", "ovday-m", `${m.name} ▼ ${Math.abs(m.fare_change_pct)}%`); x.type = "button"; x.addEventListener("click", () => { const p = all.find((q) => q.d.id === m.id); if (p) open(p); }); day.appendChild(x); }); }
  }
  function open(p) {
    const r = p.top, mod = KMOD[r.kind] || "hotels", w = /^w\d+$/.test(p.d.id);
    try { sessionStorage.setItem("ss_handoff", JSON.stringify({ mod, sel: { [w ? "city" : "dest"]: p.d.id, name: p.d.name, cc: p.d.cc, airport: p.d.airport } })); } catch (e) {}
    SND().chime(0.8); location.hash = `#/console/${mod}/m${Date.now().toString(36)}`;
  }
  function pickAt(x, y) { let best = -1, bd = 1e9; picks.forEach((p, i) => { const [px, py] = proj(p.d.lat, p.d.lon), d = Math.hypot(px - x, py - y); if (d < 6 + p.score / 12 && d < bd) { bd = d; best = i; } }); return best; }
  function showTip(i) {
    if (i < 0) { tip.hidden = true; return; }
    const p = picks[i], [x, y] = proj(p.d.lat, p.d.lon); tip.textContent = "";
    tip.append(el("span", "tk", `${(p.top.kind || "").toUpperCase()} · ${t("ov.today")} ${p.score}${p.searched ? " · ◎ " + t("ov.searched") : ""}`), el("b", null, `${p.d.name}, ${p.d.country}`));
    tip.append(el("small", "tsub", `${p.d.continent_name} · ${p.d.type || ""} · ${t("ov.idx")} ${p.top.fare_idx.toFixed(3)} (${p.top.fare_change_pct > 0 ? "+" : ""}${p.top.fare_change_pct}% ${t("ov.vsY")})${p.d.fx_change_pct != null ? ` · ${p.d.currency} ${p.d.fx_change_pct > 0 ? "+" : ""}${p.d.fx_change_pct}%` : ""}`));
    p.rows.forEach((r) => tip.append(el("small", null, `${KICO[r.kind] || "•"} ${r.product} · ${r.day_score} · margin ${Math.round(r.margin_pct)}% · ${t("ov.best")} ${r.best_week}`)));
    tip.append(el("em", null, (p.top.why.join(" · ") || "steady demand") + " · " + t("ov.click")));
    tip.hidden = false; tip.style.left = Math.min(W - 270, x + 14) + "px"; tip.style.top = Math.min(H - 150, Math.max(6, y - 20)) + "px";
  }
  cv.addEventListener("pointermove", (e) => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; const i = pickAt(mx, my); if (i !== hover) { hover = i; showTip(i); if (i >= 0) SND().tick(0.6); } cv.style.cursor = i >= 0 ? "pointer" : ""; });
  cv.addEventListener("pointerleave", () => { mx = my = -1; hover = -1; showTip(-1); });
  cv.addEventListener("click", () => { if (hover >= 0 && picks[hover]) open(picks[hover]); });
  cv.addEventListener("keydown", (e) => { if (e.key === "Enter" && picks[0]) open(picks[0]); });

  function frame(now) {
    raf = 0; if (!alive || document.hidden) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const T = now / 1000;
    g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0, W, H);
    // cursor light
    if (mx >= 0) { const gr = g.createRadialGradient(mx, my, 0, mx, my, 160); gr.addColorStop(0, "rgba(46,230,240,.13)"); gr.addColorStop(1, "rgba(46,230,240,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    // scan line
    if (!REDUCED) { scan = (scan + dt * 0.11) % 1; const sx = scan * W, sg = g.createLinearGradient(sx - 90, 0, sx, 0); sg.addColorStop(0, "rgba(255,210,31,0)"); sg.addColorStop(1, "rgba(255,210,31,.16)"); g.fillStyle = sg; g.fillRect(sx - 90, 0, 90, H); g.fillStyle = "rgba(255,210,31,.55)"; g.fillRect(sx, 0, 1, H); }
    // supply arcs from the Indian hub, with a travelling packet
    picks.forEach((p, i) => {
      if (i >= 30 && i !== hover) return;
      const d = p.d; if (d.hub_lat == null || (Math.abs(d.lat - d.hub_lat) < 0.5 && Math.abs(d.lon - d.hub_lon) < 0.5)) return;
      const [x0, y0] = proj(d.hub_lat, d.hub_lon), [x1, y1] = proj(d.lat, d.lon), cxp = (x0 + x1) / 2, cyp = Math.min(y0, y1) - Math.hypot(x1 - x0, y1 - y0) * 0.28;
      const on = i === hover; g.strokeStyle = on ? "rgba(255,255,255,.75)" : `rgba(157,123,255,${0.12 + p.score / 600})`; g.lineWidth = on ? 1.6 : 1;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cxp, cyp, x1, y1); g.stroke();
      if (!REDUCED) { const u = (T * 0.25 + p.phase) % 1, qx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cxp + u * u * x1, qy = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cyp + u * u * y1; g.fillStyle = KCOL[p.top.kind] || "#ffd21f"; g.fillRect(qx - 1.5, qy - 1.5, 3, 3); }
    });
    // picks: ping when the scan passes, pulse always, bigger on hover
    const labels = [];
    picks.forEach((p, i) => {
      const [x, y] = proj(p.d.lat, p.d.lon), col = KCOL[p.top.kind] || "#ffd21f", r = 2.2 + p.score / 24;
      if (!REDUCED && Math.abs(x / W - scan) < 0.004) p.ping = 1;
      p.ping = Math.max(0, p.ping - dt * 0.9);
      const ph = REDUCED ? 0 : (T * 0.6 + p.phase) % 1;
      g.strokeStyle = col; g.globalAlpha = (1 - ph) * 0.55; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + ph * 14, 0, Math.PI * 2); g.stroke();
      if (p.ping > 0) { g.globalAlpha = p.ping; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + (1 - p.ping) * 26, 0, Math.PI * 2); g.stroke(); }
      g.globalAlpha = 1; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = i === hover ? 16 : 6;
      g.beginPath(); g.arc(x, y, i === hover ? r * 1.5 : r, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      if (p.searched) { g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.2; g.setLineDash([2, 2]); g.beginPath(); g.arc(x, y, r + 4, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
      if (p.d.id === flashId) { const k = (T * 1.4) % 1; g.strokeStyle = `rgba(255,210,31,${(1 - k).toFixed(3)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r + 6 + k * 34, 0, Math.PI * 2); g.stroke(); }
      if (i < 10 || i === hover || p.d.id === flashId) {   // labels skip any spot already taken, so clustered cities stay readable
        const txt = p.d.name.toUpperCase().replace(/ \(.*\)/, ""); g.font = "600 10px 'IBM Plex Mono', monospace"; const w = g.measureText(txt).width;
        let lx = x + r + 5, ly = y + 3; const hit = (a) => labels.some((b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y - 10 < b.y && a.y > b.y - 10);
        let box = { x: lx, y: ly, w }; if (hit(box)) { box = { x: x - r - 5 - w, y: ly, w }; if (hit(box)) box = null; }
        if (box || i === hover) { box = box || { x: lx, y: ly, w }; labels.push(box); g.fillStyle = i === hover ? "#fff" : "rgba(237,234,255,.85)"; g.fillText(txt, box.x, box.y); }
      }
    });
    // hubs
    const hubs = new Set(); picks.forEach((p) => p.d.hub_lat != null && hubs.add(p.d.hub_lat + "," + p.d.hub_lon));
    hubs.forEach((h) => { const [la, lo] = h.split(",").map(Number), [x, y] = proj(la, lo); g.fillStyle = "#3ee8a4"; g.fillRect(x - 3, y - 3, 6, 6); });
    if (!live && !picks.length) { g.fillStyle = "rgba(155,149,184,.8)"; g.font = "500 12px 'IBM Plex Mono', monospace"; g.fillText("Atlas unavailable: start the backend to plot today's picks.", 16, H - 16); }
  }
  const run = () => { if (alive && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const isOverview = () => !location.hash || /console\/overview/.test(location.hash) || location.hash === "#/console";
  function check() { const vis = isOverview() && !document.hidden; if (vis && !alive) { alive = true; if (!W || W !== cv.getBoundingClientRect().width) size(); run(); if (loadedAt && Date.now() - loadedAt > 15000) loadData(); } else if (!vis) alive = false; }
  /* add any place: search → remember it server-side → it joins the atlas (and the catalog every module uses) */
  (function addBox() {
    const inp = $("#ovAdd"), box = $("#ovAddSug"); if (!inp) return; let tm, items = [], act = 0;
    const draw = () => { box.textContent = ""; box.hidden = !items.length; items.forEach((r, i) => { const b = el("button", "ovs" + (i === act ? " is-hi" : "")); b.type = "button"; b.append(el("b", null, r.name), el("span", null, " " + [r.region, r.country, r.airport].filter((x, i, a) => x && a.indexOf(x) === i).join(" · "))); b.addEventListener("mousedown", (e) => { e.preventDefault(); pick(r); }); box.appendChild(b); }); box.scrollTop = 0; };
    async function pick(r) {
      inp.value = ""; items = []; draw(); SND().chime(0.7);
      if (!/^w\d+$/.test(r.id)) { flashId = r.id; cont = "ALL"; renderConts(); applyFilter(); return; }
      try { await fetch(API + "/atlas/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id }) }); } catch (e) {}
      flashId = r.id; cont = "ALL"; await loadData();
      const i = picks.findIndex((p) => p.d.id === r.id); if (i >= 0) { hover = i; showTip(i); }
    }
    inp.addEventListener("input", () => { clearTimeout(tm); const q = inp.value.trim(); if (q.length < 2) { items = []; draw(); return; } tm = setTimeout(() => fetch(`${API}/search?q=${encodeURIComponent(q)}&limit=6`).then((r) => r.json()).then((j) => { items = j.results || []; act = 0; draw(); }).catch(() => {}), 160); });
    inp.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { act = (act + (e.key === "ArrowDown" ? 1 : items.length - 1)) % Math.max(1, items.length); draw(); e.preventDefault(); } if (e.key === "Enter" && items[act]) { e.preventDefault(); pick(items[act]); } if (e.key === "Escape") { items = []; draw(); } });
    inp.addEventListener("blur", () => setTimeout(() => { items = []; draw(); }, 150));
  })();
  addEventListener("hashchange", () => setTimeout(check, 60)); document.addEventListener("visibilitychange", check);
  new ResizeObserver(() => { if (size()) run(); }).observe(cv);
  addEventListener("ss:lang", () => { const h = $("#ovMapH"); if (h) h.textContent = t("ov.map"); renderConts(); if (atlas) renderSide(atlas); });
  Promise.all([loadLand(), loadData()]).then(() => { size(); check(); });
  window.SS_OVMAP = { reload: loadData };
})();
