"""Inbound live data from the real world: 7-day weather (Open-Meteo, no key) and INR exchange rates
(open.er-api.com, with a keyless currency-api fallback). Cached, short timeouts, and an honest 'unavailable' state when offline;
it never blocks the planner."""
from __future__ import annotations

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
    req = urllib.request.Request(url, headers={"User-Agent": "STOCKSHOCK/9 (hackathon demo)"})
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


def weather(lat: float, lon: float) -> dict:
    def fetch():
        d = _get("https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&daily=weather_code,temperature_2m_max,"
                 "temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7" % (lat, lon))
        dl = d["daily"]
        days = [{"date": dl["time"][i], "code": dl["weather_code"][i], "label": WMO.get(dl["weather_code"][i], "mixed"),
                 "tmax": dl["temperature_2m_max"][i], "tmin": dl["temperature_2m_min"][i],
                 "rain_pct": dl["precipitation_probability_max"][i]} for i in range(len(dl["time"]))]
        wet = sum(1 for x in days if (x["rain_pct"] or 0) >= 60 or x["code"] >= 63)
        hot = sum(1 for x in days if (x["tmax"] or 0) >= 38)
        note = (f"Wet on {wet} of 7 days: outdoor experiences may soften, keep them on LIVE ONLY." if wet >= 3 else
                f"Very hot on {hot} days: daytime activities may soften." if hot >= 3 else
                "Fair week: no weather reason to change the plan.")
        return {"status": "live", "source": "open-meteo.com", "days": days, "note": note, "wet_days": wet}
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
