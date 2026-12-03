"""The world opportunity atlas behind the Overview map.

- At least 12 cities on every inhabited continent (plus the hand-picked catalog), resolved from the world city table.
- Every place anyone searches for and uses in ANY module (planner, flights, hotels, experiences, lab, live, Volt) is
  remembered in SQLite and joins the atlas, the catalog and the radar from then on.
- It changes every day: the radar window rolls forward weekly, and each pick carries today's buy-price index
  (a modelled daily fare/rate cycle per city x product, deterministic for the date so everyone sees the same map),
  plus the live INR exchange rate for that city's currency when the FX feed is reachable (snapshotted daily, so the
  day-on-day move is real). Cheaper-than-usual buy prices today lift a pick; expensive ones push it down.
"""
from __future__ import annotations

import hashlib
import math
import threading
import time
from datetime import date

from .store import LOCK, db

# continent → cities (name, ISO country). Resolved once against the 171k-city table.
ATLAS = {
    "AS": [("Tokyo", "JP"), ("Kyoto", "JP"), ("Seoul", "KR"), ("Hong Kong", "HK"), ("Kuala Lumpur", "MY"), ("Hanoi", "VN"),
           ("Kathmandu", "NP"), ("Colombo", "LK"), ("Istanbul", "TR"), ("Doha", "QA"), ("Taipei", "TW"), ("Siem Reap", "KH"),
           ("Muscat", "OM"), ("Ho Chi Minh City", "VN")],
    "EU": [("Rome", "IT"), ("Barcelona", "ES"), ("Amsterdam", "NL"), ("Prague", "CZ"), ("Vienna", "AT"), ("Lisbon", "PT"),
           ("Berlin", "DE"), ("Reykjavik", "IS"), ("Athens", "GR"), ("Edinburgh", "GB"), ("Venice", "IT"), ("Budapest", "HU"),
           ("Dubrovnik", "HR"), ("Zermatt", "CH")],
    "AF": [("Cape Town", "ZA"), ("Nairobi", "KE"), ("Marrakesh", "MA"), ("Cairo", "EG"), ("Zanzibar", "TZ"), ("Livingstone", "ZM"),
           ("Johannesburg", "ZA"), ("Victoria", "SC"), ("Kigali", "RW"), ("Casablanca", "MA"), ("Windhoek", "NA"), ("Accra", "GH"),
           ("Arusha", "TZ"), ("Lagos", "NG")],
    "NA": [("New York", "US"), ("Los Angeles", "US"), ("San Francisco", "US"), ("Las Vegas", "US"), ("Miami", "US"), ("Orlando", "US"),
           ("Honolulu", "US"), ("Toronto", "CA"), ("Vancouver", "CA"), ("Banff", "CA"), ("Cancun", "MX"), ("Mexico City", "MX"),
           ("Havana", "CU"), ("Punta Cana", "DO")],
    "SA": [("Rio de Janeiro", "BR"), ("Sao Paulo", "BR"), ("Buenos Aires", "AR"), ("Lima", "PE"), ("Cusco", "PE"), ("Santiago", "CL"),
           ("Bogota", "CO"), ("Cartagena", "CO"), ("Medellin", "CO"), ("Quito", "EC"), ("Montevideo", "UY"), ("La Paz", "BO"),
           ("Ushuaia", "AR"), ("Mendoza", "AR"), ("Salvador", "BR")],
    "OC": [("Sydney", "AU"), ("Melbourne", "AU"), ("Brisbane", "AU"), ("Perth", "AU"), ("Gold Coast", "AU"), ("Cairns", "AU"),
           ("Adelaide", "AU"), ("Hobart", "AU"), ("Auckland", "NZ"), ("Queenstown", "NZ"), ("Wellington", "NZ"), ("Christchurch", "NZ"),
           ("Nadi", "FJ"), ("Papeete", "PF")],
}
CONT_NAME = {"AS": "Asia", "EU": "Europe", "AF": "Africa", "NA": "North America", "SA": "South America", "OC": "Oceania", "AN": "Antarctica"}
SCHEMA = """
CREATE TABLE IF NOT EXISTS places (id TEXT PRIMARY KEY, name TEXT NOT NULL, cc TEXT, added REAL NOT NULL, uses INTEGER NOT NULL DEFAULT 1, last REAL NOT NULL);
CREATE TABLE IF NOT EXISTS fx_daily (day TEXT NOT NULL, cur TEXT NOT NULL, per_inr REAL NOT NULL, PRIMARY KEY (day, cur));
"""
_ready = False
_mem = threading.RLock()
_resolved: list | None = None
_cache: dict = {}


def _db():
    global _ready
    c = db()
    if not _ready:
        with LOCK:
            c.executescript(SCHEMA)
        _ready = True
    return c


def _w():
    from .world import world
    return world()


def resolved() -> list[tuple[str, str]]:
    """[(world id, continent)] for the curated atlas, resolved once."""
    global _resolved
    with _mem:
        if _resolved is None:
            w, out = _w(), []
            for cont, cities in ATLAS.items():
                for name, cc in cities:
                    hits = [h for h in w.search(f"{name}, {cc}", 3) if h["cc"] == cc] or [h for h in w.search(name, 5) if h["cc"] == cc]
                    if hits:
                        out.append((hits[0]["id"], cont))
            _resolved = out
        return _resolved


def continent(d: dict) -> str:
    cc = (d.get("cc") or "").upper()
    if not cc and d.get("country") == "India":
        cc = "IN"
    return _w().countries.get(cc, ("", "AS"))[1] or "AS"


def record(dest: dict) -> None:
    """Remember a searched place (any world city a module used). Featured catalog cities are already on the map."""
    wid = str(dest.get("id") or "")
    if not wid.startswith("w") or not wid[1:].isdigit():
        return
    now = time.time()
    try:
        with LOCK:
            _db().execute("INSERT INTO places (id, name, cc, added, last) VALUES (?,?,?,?,?) "
                          "ON CONFLICT(id) DO UPDATE SET uses = uses + 1, last = excluded.last",
                          (wid, str(dest.get("name") or "")[:60], dest.get("cc") or "", now, now))
    except Exception:  # noqa: BLE001 - remembering is best-effort, never blocks a plan
        pass


def add(wid: str) -> dict:
    w = _w()
    i = w.get(wid)
    record(w.brief(i))
    return {"ok": True, "id": f"w{i}", "name": w.cities[i][0]}


def searched(limit: int = 60) -> list[str]:
    try:
        return [r["id"] for r in _db().execute("SELECT id FROM places ORDER BY last DESC LIMIT ?", (limit,)).fetchall()]
    except Exception:  # noqa: BLE001
        return []


def dests() -> list[dict]:
    """World-city profiles for the atlas + every searched place, de-duplicated against the featured catalog."""
    from . import catalog as cat
    w = _w()
    feat = {(d["name"].lower(), d.get("cc", "")) for d in cat.all_destinations()}
    seen, out = set(), []
    srch = set(searched())
    for wid in [x for x, _ in resolved()] + list(srch):
        if wid in seen:
            continue
        seen.add(wid)
        try:
            p = w.profile(w.get(wid))
        except ValueError:
            continue
        if (p["name"].lower(), p["cc"]) in feat:
            continue
        from .catalog import SEASONS
        p["type_label"] = SEASONS.get(p["type"], {}).get("label", p["type"])
        p["featured"] = False
        p["searched"] = wid in srch
        out.append(p)
    return out


def version() -> str:
    return hashlib.sha1(",".join(sorted(searched(500))).encode()).hexdigest()[:10]


# ------------------------------------------------------------------ the daily signal
def _phase(key: str) -> tuple[float, float, float]:
    h = hashlib.sha256(key.encode()).digest()
    return tuple(h[i] / 255 * 2 * math.pi for i in range(3))


def fare_index(dest_id: str, kind: str, day: date) -> float:
    """Today's buy-price index for one city x product (1.0 = its usual level): three overlapping cycles (weekly,
    ~3-weekly, ~2-monthly) with a per-city phase, so every city moves on its own rhythm and the map changes daily."""
    a, b, c = _phase(f"{dest_id}:{kind}")
    d = day.toordinal()
    return 1 + 0.055 * math.sin(2 * math.pi * d / 7 + a) + 0.04 * math.sin(2 * math.pi * d / 23 + b) + 0.03 * math.sin(2 * math.pi * d / 61 + c)


def _fx_today(day: date) -> dict:
    """{currency: (per_inr today, per_inr on the previous snapshot day)} from the live feed, snapshotted per day."""
    from . import live
    r = live._cached("fx:INR", lambda: {**live._get("https://open.er-api.com/v6/latest/INR"), "status": "live"})
    rates = r.get("rates") if isinstance(r, dict) else None
    if not rates:
        return {}
    key = day.isoformat()
    try:
        with LOCK:
            c = _db()
            c.executemany("INSERT OR IGNORE INTO fx_daily VALUES (?,?,?)", [(key, k, float(v)) for k, v in rates.items() if v])
            prev = {row["cur"]: row["per_inr"] for row in c.execute(
                "SELECT cur, per_inr FROM fx_daily WHERE day = (SELECT MAX(day) FROM fx_daily WHERE day < ?)", (key,)).fetchall()}
    except Exception:  # noqa: BLE001
        prev = {}
    return {k: (float(v), prev.get(k)) for k, v in rates.items() if v}


def today(service, cat, weeks: int = 8) -> dict:
    """The map for today. Cached per (date, searched-places version)."""
    day = date.today()
    key = (day.isoformat(), version(), weeks)
    with _mem:
        if key in _cache:
            return _cache[key]
    t0 = time.time()
    feat = cat.all_destinations()
    world_d = dests()
    every = feat + world_d
    rad = service.radar(every, weeks=weeks, limit=100000)
    by = {}
    for r in rad.get("rows", []):
        by.setdefault(r["dest_id"], []).append(r)
    try:
        fx = _fx_today(day)
    except Exception:  # noqa: BLE001 - offline: the modelled index still moves daily
        fx = {}
    from .live import CURRENCY
    picks = []
    for d in every:
        rows = sorted(by.get(d["id"], []), key=lambda r: -r["score"])
        if not rows:
            continue
        cur = CURRENCY.get((d.get("cc") or "").upper())
        fxm, fxc = 1.0, None
        if cur and cur != "INR" and cur in fx and fx[cur][1]:
            now_r, prev_r = fx[cur]
            fxm = prev_r / now_r                 # rupees buy fewer units today → buying there costs more
            fxc = round((fxm - 1) * 100, 2)
        top3 = []
        for r in rows[:3]:
            fi = fare_index(d["id"], r["kind"], day) * fxm
            fy = fare_index(d["id"], r["kind"], date.fromordinal(day.toordinal() - 1)) * fxm
            day_score = r["score"] * (1 + 0.9 * (1 - fi))
            top3.append({**{k: r[k] for k in ("product", "kind", "score", "margin_pct", "best_week", "why", "demand", "search_momentum",
                                              "sold_out_weeks", "price_idx", "est_return_pct")},
                         "fare_idx": round(fi, 3), "fare_change_pct": round((fi / fy - 1) * 100, 1), "day_score": day_score})
        top3.sort(key=lambda x: -x["day_score"])
        cont = continent(d)
        picks.append({"id": d["id"], "name": d["name"], "country": d.get("country", ""), "cc": d.get("cc", ""), "lat": d["lat"], "lon": d["lon"],
                      "airport": d.get("airport"), "hub": d.get("hub"), "hub_lat": d.get("hub_lat"), "hub_lon": d.get("hub_lon"),
                      "type": d.get("type_label") or d.get("type"), "continent": cont, "continent_name": CONT_NAME.get(cont, cont),
                      "featured": bool(d.get("featured")), "searched": bool(d.get("searched")), "fx_change_pct": fxc,
                      "currency": cur, "top": top3[0], "rows": top3, "_s": top3[0]["day_score"]})
    mx = max((p["_s"] for p in picks), default=1) or 1
    for p in picks:
        p["score"] = round(100 * max(p.pop("_s"), 0) / mx)
        for r in p["rows"]:
            r["day_score"] = round(100 * max(r["day_score"], 0) / mx)
    picks.sort(key=lambda p: -p["score"])
    # every city stays on the map (the curated list guarantees 12+ per continent); the UI filters by continent
    keep, count = picks, {}
    for p in picks:
        count[p["continent"]] = count.get(p["continent"], 0) + 1
    for i, p in enumerate(keep):
        p["rank"] = i + 1
    movers = sorted(keep, key=lambda p: p["top"]["fare_change_pct"])[:3]
    out = {"date": day.isoformat(), "start": rad.get("start"), "weeks": weeks, "scanned": len(every), "seconds": round(time.time() - t0, 2),
           "fx": "live" if fx else "unavailable", "counts": count, "continents": {k: CONT_NAME[k] for k in count},
           "searched": [p["id"] for p in keep if p["searched"]], "picks": keep,
           "movers": [{"id": p["id"], "name": p["name"], "product": p["top"]["product"], "fare_change_pct": p["top"]["fare_change_pct"]} for p in movers],
           "method": "Weekly radar (history, search momentum, sold-outs, margin) x today's buy-price index (modelled daily cycle per city"
                     " and product, times the live INR exchange-rate move when the FX feed is reachable)."}
    with _mem:
        _cache.clear(); _cache[key] = out
    return out
