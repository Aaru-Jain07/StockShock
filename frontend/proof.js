/* The landing's and the ad's proof figures, computed by the engine: the 2025-26 season replayed window by window with
   only the data available then, scored on what sold. data/proof-goa.json is the engine's own output (written by
   others/build_proof.py, and tests/test_proof_snapshot.py fails if it ever disagrees with the engine), so the figures show
   at once even while a cold server wakes; the live engine (/api/proof) is then asked and its answer replaces it. */
(function () {
  const API = (window.STOCKSHOCK_API || "") + "/api";
  const get = (u, ms) => {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const tm = setTimeout(() => ctl && ctl.abort(), ms);
    return fetch(u, ctl ? { signal: ctl.signal } : {}).then((r) => (r.ok ? r.json() : null)).catch(() => null).finally(() => clearTimeout(tm));
  };
  const saved = get("data/proof-goa.json", 8000);
  window.SS_PROOF = saved.then((p) => p || get(API + "/proof?dest=goa", 45000));
  // then confirm with the live engine; if it ever answers differently, the page follows the engine
  window.SS_PROOF_LIVE = get(API + "/proof?dest=goa", 60000);
  // the same season for each featured city (Goa, Dubai, Bali, London), so one good city is never sold as the whole story
  window.SS_PROOF_CITIES = get("data/proof-cities.json", 8000).then((p) => p || get(API + "/proof/cities", 60000));
  window.SS_INR = (v) => (Math.abs(v) >= 1e7 ? "₹" + (v / 1e7).toFixed(2) + " Cr" : "₹" + (v / 1e5).toFixed(1) + " L");
})();
