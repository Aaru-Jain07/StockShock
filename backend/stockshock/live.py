"""Inbound live data from the real world: 7-day weather (Open-Meteo, with MET Norway and wttr.in fallbacks, no keys) and INR exchange rates
(open.er-api.com, with a keyless currency-api fallback). Cached, short timeouts, and an honest 'unavailable' state when offline;
it never blocks the planner."""
from __future__ import annotations

import calendar
import json
import threading
import time
import urllib.request

_CACHE: dict = {}
_LOCK = threading.Lock()
TTL = 1800

CURRENCY = {"IN": "INR", "AE": "AED", "TH": "THB", "ID": "IDR", "SG": "SGD", "MV": "MVR", "MU": "MUR", "FR": "EUR", "GB": "GBP",
            "CH": "CHF", "US": "USD", "DE": "EUR", "IT": "EUR", "ES": "EUR", "NL": "EUR", "PT": "EUR", "GR": "EUR", "AT": "EUR",
            "IE": "EUR", "BE": "EUR", "FI": "EUR", "JP": "JPY", "CN": "CNY", "HK": "HKD", "KR": "KRW", "MY": "MYR", "VN": "VND",
            "PH": "PHP", "LK": "LKR", "NP": "NPR", "BT": "BTN", "BD": "BDT", "PK": "PKR", "AU": "AUD", "NZ": "NZD", "CA": "CAD",
            "MX": "MXN", "BR": "BRL", "AR": "ARS", "ZA": "ZAR", "KE": "KES", "EG": "EGP", "MA": "MAD", "TR": "TRY", "SA": "SAR",
            "QA": "QAR", "OM": "OMR", "KW": "KWD", "BH": "BHD", "IL": "ILS", "RU": "RUB", "SE": "SEK", "NO": "NOK", "DK": "DKK",
            "PL": "PLN", "CZ": "CZK", "HU": "HUF", "TZ": "TZS", "NG": "NGN", "SC": "SCR", "FJ": "FJD", "KH": "KHR", "LA": "LAK"}
WMO = {0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "fog", 51: "drizzle", 53: "drizzle",
       55: "drizzle", 61: "rain", 63: "rain", 65: "heavy rain", 71: "snow", 73: "snow", 75: "heavy snow", 80: "showers",
       81: "showers", 82: "violent showers", 95: "thunderstorm", 96: "thunderstorm + hail", 99: "thunderstorm + hail"}


def _get(url: str, timeout: float = 4.0) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "STOCKSHOCK/9 github.com/Aaru-Jain07/StockShock"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def _cached(key: str, fn):
    now = time.time()
    with _LOCK:
        hit = _CACHE.get(key)
        if hit and now - hit[0] < TTL:
            return {**hit[1], "cached": True}
    try:
        val = fn()
        with _LOCK:
            _CACHE[key] = (now, val)
            if len(_CACHE) > 256:
                _CACHE.pop(next(iter(_CACHE)))
        return {**val, "cached": False}
    except Exception as e:  # network down, blocked, rate-limited: say so, never guess
        if hit:
            return {**hit[1], "cached": True, "stale": True}
        return {"status": "unavailable", "reason": type(e).__name__}


def _note(days: list) -> tuple:
    wet = sum(1 for x in days if (x["rain_pct"] or 0) >= 60 or x["code"] >= 63)
    hot = sum(1 for x in days if (x["tmax"] or 0) >= 38)
    note = (f"Wet on {wet} of {len(days)} days: outdoor experiences may soften, keep them on LIVE ONLY." if wet >= 3 else
            f"Very hot on {hot} days: daytime activities may soften." if hot >= 3 else
            "Fair week: no weather reason to change the plan.")
    return note, wet


def _sym(text: str) -> tuple:
    """A weather word from MET Norway's symbol or wttr.in's description -> (WMO-like code, label)."""
    t = (text or "").lower().replace(" ", "")
    for key, code in (("thunder", 95), ("heavyrain", 65), ("heavysnow", 75), ("snow", 73), ("sleet", 73), ("shower", 80),
                      ("drizzle", 53), ("rain", 63), ("fog", 45), ("mist", 45), ("partly", 2), ("fair", 1), ("clear", 0),
                      ("sunny", 0), ("cloudy", 3), ("overcast", 3)):
        if key in t:
            return code, WMO.get(code, "mixed")
    return 3, "mixed"


def _w_openmeteo(lat, lon):
    d = _get("https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&daily=weather_code,temperature_2m_max,"
             "temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7" % (lat, lon))
    dl = d["daily"]
    days = [{"date": dl["time"][i], "code": dl["weather_code"][i], "label": WMO.get(dl["weather_code"][i], "mixed"),
             "tmax": dl["temperature_2m_max"][i], "tmin": dl["temperature_2m_min"][i],
             "rain_pct": dl["precipitation_probability_max"][i]} for i in range(len(dl["time"]))]
    return days, "open-meteo.com"


def _w_metno(lat, lon):
    d = _get("https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=%.3f&lon=%.3f" % (lat, lon), timeout=6.0)
    off = round(lon / 15.0)            # local day from longitude: close enough to group hours into days
    by: dict = {}
    for ts in d["properties"]["timeseries"]:
        tm = time.gmtime(calendar.timegm(time.strptime(ts["time"][:19], "%Y-%m-%dT%H:%M:%S")) + off * 3600)
        day = time.strftime("%Y-%m-%d", tm)
        x = by.setdefault(day, {"t": [], "p": [], "sym": {}})
        x["t"].append(ts["data"]["instant"]["details"]["air_temperature"])
        nxt = ts["data"].get("next_6_hours") or ts["data"].get("next_1_hours") or {}
        det = nxt.get("details") or {}
        pp = det.get("probability_of_precipitation")
        if pp is None and det.get("precipitation_amount") is not None:   # no chance given here: estimate it from the amount
            mm = det["precipitation_amount"]
            pp = 0 if mm <= 0 else 30 if mm < 1 else 60 if mm < 5 else 85
        if pp is not None:
            x["p"].append(pp)
        sc = (nxt.get("summary") or {}).get("symbol_code")
        if sc:
            sc = sc.split("_")[0]
            x["sym"][sc] = x["sym"].get(sc, 0) + 1
    keys = sorted(by)
    if len(keys) > 1 and len(by[keys[0]]["t"]) < 3:   # a sliver of today late at night says nothing useful
        keys = keys[1:]
    days = []
    for day in keys[:7]:
        x = by[day]
        code, label = _sym(max(x["sym"], key=x["sym"].get) if x["sym"] else "")
        days.append({"date": day, "code": code, "label": label, "tmax": max(x["t"]), "tmin": min(x["t"]),
                     "rain_pct": round(max(x["p"])) if x["p"] else None})
    if len(days) < 3:
        raise RuntimeError("met.no")
    return days, "met.no"


def _w_wttr(lat, lon):
    d = _get("https://wttr.in/%.3f,%.3f?format=j1" % (lat, lon), timeout=6.0)
    days = []
    for w in d["weather"]:
        hrs = w.get("hourly") or []
        desc = hrs[len(hrs) // 2]["weatherDesc"][0]["value"] if hrs else ""
        code, label = _sym(desc)
        rain = max((int(h.get("chanceofrain", 0)) for h in hrs), default=None)
        days.append({"date": w["date"], "code": code, "label": label, "tmax": float(w["maxtempC"]), "tmin": float(w["mintempC"]),
                     "rain_pct": rain})
    if not days:
        raise RuntimeError("wttr.in")
    return days, "wttr.in"


def weather(lat: float, lon: float) -> dict:
    def fetch():
        # three free, keyless sources: Open-Meteo first; a shared host IP can be rate-limited there, so fall back
        last = None
        for src in (_w_openmeteo, _w_metno, _w_wttr):
            try:
                days, source = src(lat, lon)
                note, wet = _note(days)
                return {"status": "live", "source": source, "days": days, "note": note, "wet_days": wet}
            except Exception as e:
                last = e
        raise last or RuntimeError("weather")
    return _cached(f"w:{lat:.2f},{lon:.2f}", fetch)


def _fx_fetch():
    # two free, keyless sources: a cold start or a blip on one no longer shows FX as unavailable
    try:
        d = _get("https://open.er-api.com/v6/latest/INR", timeout=6.0)
        if d.get("result") != "success":
            raise RuntimeError("fx")
        return {"status": "live", "source": "open.er-api.com", "updated": d.get("time_last_update_utc"), "rates": d["rates"]}
    except Exception:
        last = None
        for url in ("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/inr.json",
                    "https://latest.currency-api.pages.dev/v1/currencies/inr.json"):
            try:
                d = _get(url, timeout=6.0)
                rates = {k.upper(): v for k, v in (d.get("inr") or {}).items() if isinstance(v, (int, float))}
                if not rates:
                    raise RuntimeError("fx")
                return {"status": "live", "source": "fawazahmed0/currency-api", "updated": d.get("date"), "rates": rates}
            except Exception as e:
                last = e
        raise last or RuntimeError("fx")


def fx_rates() -> dict:
    """INR rates against every currency, cached. One cache entry shared by the live panel and the daily map, so both
    always see the same shape (status, source, updated, rates)."""
    return _cached("fx:INR", _fx_fetch)


def fx(cc: str | None) -> dict:
    cur = CURRENCY.get((cc or "").upper(), "USD")
    if cur == "INR":          # an Indian city: show the rate that matters for international inventory
        cur = "USD"

    r = fx_rates()
    if r.get("status") == "unavailable":
        return {**r, "currency": cur}
    rate = (r.get("rates") or {}).get(cur)
    return {"status": r.get("status", "live"), "source": r.get("source", "open.er-api.com"), "updated": r.get("updated"), "cached": r.get("cached"),
            "stale": r.get("stale", False), "currency": cur, "per_inr": rate,
            "inr_per_unit": round(1 / rate, 4) if rate else None}


def city_live(lat, lon, cc) -> dict:
    try:
        lat, lon = float(lat), float(lon)
    except (TypeError, ValueError):
        return {"weather": {"status": "unavailable", "reason": "no coordinates"}, "fx": fx(cc)}
    out = {"at": int(time.time())}
    for k, fn in (("weather", lambda: weather(lat, lon)), ("fx", lambda: fx(cc))):
        try:          # a surprise in one feed shows as that feed being unavailable, never as a server error
            out[k] = fn()
        except Exception as e:
            out[k] = {"status": "unavailable", "reason": type(e).__name__}
            if k == "fx":
                out[k]["currency"] = CURRENCY.get((cc or "").upper(), "USD").replace("INR", "USD")
    return out
