/* STOCKSHOCK service worker (v16, the BriefReady pattern).
   - Pages: network first, cache when offline. Scripts, styles, data: stale-while-revalidate — served from cache at once, refreshed in the background.
   - GET /api/*: network first with a 2.5 s timeout, falling back to the last good answer, so the console still opens offline.
   - POST and anything cross-origin (fonts, Wikimedia photos) pass straight through. Auth routes are never cached. */
const V = "ss-v55";
const SHELL = ["./", "index.html", "signin.html", "console.html", "guide.html", "status.html", "style.css?v=17", "landing.css?v=17", "v9.css?v=24", "polish.css?v=15",
  "lite.css?v=17", "shell.css?v=19", "i18n.js?v=17", "i18n-in.js?v=15", "i18n-v14.js?v=15", "i18n-v16.js?v=16", "i18n-v18.js?v=20", "i18n-v20.js?v=5", "fps.js?v=1", "credits.html", "v18.css?v=28", "pages.css?v=16", "app.js?v=25", "polish.js?v=18", "volt.js?v=17", "shell.js?v=18", "plans.js?v=2",
  "console-v9.js?v=25", "ovmap.js?v=19", "tour.js?v=18", "console-sound.js?v=15", "lens.js?v=26", "ad-sound.js?v=20", "meter.js?v=15", "landing.js?v=30",
  "sw-register.js?v=16", "proof.js?v=3", "data/proof-goa.json", "data/proof-cities.json", "signin.js?v=21", "film2d.js?v=25", "data/top.json", "data/land.png", "reel/dubai.webp"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== V + "-api").map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/api/")) {
    if (u.pathname.startsWith("/api/auth") || u.pathname.startsWith("/api/ledger") || u.pathname.startsWith("/api/notify") || u.pathname === "/api/selftest" || u.pathname === "/api/health") return;
    // v17: a server still waking up must not hold the screen: after 0.9 s today's last good answer is shown, and the
    // network answer, when it lands, refreshes the cache for the next look. With no answer from today, it waits.
    const net = fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(V + "-api").then((c) => c.put(r, copy)); } return res; });
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      const today = async () => {
        const hit = await (await caches.open(V + "-api")).match(r);
        const d = hit && Date.parse(hit.headers.get("date") || "");
        return hit && (!d || new Date(d).toDateString() === new Date().toDateString()) ? hit : null;
      };
      try {
        return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 900))]);
      } catch (err) {
        const hit = await today();
        if (hit) return hit;
        try { return await net; } catch (e2) { const any = await (await caches.open(V + "-api")).match(r); if (any) return any; throw e2; }
      }
    })());
    return;
  }
  if (r.mode === "navigate") {   // pages: network first (a new deploy shows at once), the cached page when offline
    // v23: when Render answers 502/503/504 (the free server waking up, restarting or redeploying), show the last good
    // copy of the page instead of the browser's "This page isn't working"; the page then waits for the engine itself.
    const cached = async () => (await caches.match(r, { ignoreSearch: true })) || caches.match(u.pathname.endsWith("console.html") ? "console.html" : u.pathname.endsWith("signin.html") ? "signin.html" : "index.html");
    e.respondWith(fetch(r).then(async (res) => {
      if (res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); return res; }
      if (res.status >= 502 && res.status <= 504) return (await cached()) || res;
      return res;
    }).catch(async () => (await cached()) || Response.error()));
    return;
  }
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(r, { ignoreSearch: false });
    const net = fetch(r).then((res) => { if (res.ok && res.type === "basic") c.put(r, res.clone()); return res; }).catch(() => hit || caches.match("index.html"));
    return hit || net;
  }));
});
