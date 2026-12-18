/* STOCKSHOCK · registers the service worker (sw.js): the app shell is cached, so a second visit paints instantly and works offline. */
if ("serviceWorker" in navigator && location.protocol !== "file:") addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
