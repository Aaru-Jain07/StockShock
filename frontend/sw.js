/* STOCKSHOCK service worker (v16, the BriefReady pattern).
   - Pages: network first, cache when offline. Scripts, styles, data: stale-while-revalidate — served from cache at once, refreshed in the background.
   - GET /api/*: network first with a 2.5 s timeout, falling back to the last good answer, so the console still opens offline.
   - POST and anything cross-origin (fonts, Wikimedia photos) pass straight through. Auth routes are never cached. */
const V = "ss-v16";
const SHELL = ["./", "index.html", "signin.html", "console.html", "guide.html", "status.html", "style.css?v=15", "landing.css?v=15", "v9.css?v=15", "polish.css?v=15",
  "lite.css?v=16", "shell.css?v=16", "i18n.js?v=15", "i18n-in.js?v=15", "i18n-v14.js?v=15", "i18n-v16.js?v=16", "pages.css?v=16", "app.js?v=16", "polish.js?v=16", "volt.js?v=16", "shell.js?v=16",
  "console-v9.js?v=15", "ovmap.js?v=15", "tour.js?v=16", "console-sound.js?v=15", "ring.js?v=16", "ad-sound.js?v=15", "meter.js?v=15", "landing.js?v=16",
  "sw-register.js?v=16", "signin.js?v=16", "data/top.json", "data/land.png", "reel/dubai.jpg"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/api/")) {
    if (u.pathname.startsWith("/api/auth") || u.pathname.startsWith("/api/ledger") || u.pathname.startsWith("/api/notify") || u.pathname === "/api/selftest" || u.pathname === "/api/health") return;
    e.respondWith((async () => {
      const c = await caches.open(V + "-api");
      try {
        const res = await Promise.race([fetch(r), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 2500))]);
        if (res.ok) c.put(r, res.clone());
        return res;
      } catch (err) { const hit = await c.match(r); if (hit) return hit; return fetch(r); }
    })());
    return;
  }
  if (r.mode === "navigate") {   // pages: network first (a new deploy shows at once), the cached page when offline
    e.respondWith(fetch(r).then((res) => { if (res.ok) caches.open(V).then((c) => c.put(r, res.clone())); return res; }).catch(async () => (await caches.match(r)) || caches.match("index.html")));
    return;
  }
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(r, { ignoreSearch: false });
    const net = fetch(r).then((res) => { if (res.ok && res.type === "basic") c.put(r, res.clone()); return res; }).catch(() => hit || caches.match("index.html"));
    return hit || net;
  }));
});
