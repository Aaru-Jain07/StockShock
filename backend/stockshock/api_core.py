"""Request handling shared by the FastAPI app (app.py) and the zero-dependency dev server (dev_server.py)."""
from __future__ import annotations

import json
import re
import threading

import numpy as np

from . import service

# the solver is not thread-safe, so heavy requests run one at a time (each takes ~1-2 s)
_LOCK = threading.Lock()
_RADAR: dict = {}
_ATLAS: dict = {}
_CATALOG: dict = {}

# ---- plan, replay, frontier, portfolio, what-if, backtest: the same question gets the same answer (seeded futures,
# deterministic solver), so answers are kept in memory, and the default-budget ones also on disk for their week ----
from collections import OrderedDict as _OD
_MEMO: "_OD[tuple, dict]" = _OD()
# the console's opening question in each module (app.js: state.m defaults + params())
def _trim():
    """v23: after the start-up warm-up, hand the scratch memory of the forecasts back to the system. Render's free
    instance has 512 MB, and the warm-up's temporary arrays otherwise stay counted against it."""
    import gc
    gc.collect()
    try:
        import ctypes
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except Exception:  # noqa: BLE001  (not glibc: nothing to trim)
        pass


DEFAULT_PLANS = ({"weeks": "8", "budget": "100", "risk": "balanced", "kinds": "flight", "dest": "dubai", "origin": "DEL"},
                 {"weeks": "8", "budget": "100", "risk": "balanced", "kinds": "hotel", "dest": "dubai"},
                 {"weeks": "8", "budget": "100", "risk": "balanced", "kinds": "activity,transfer", "dest": "goa"})
DEFAULT_PORTFOLIO = {"ids": "goa,dubai,bali,london", "budget_inr": "30000000", "weeks": "8", "risk": "balanced",
                     "kinds": "flight,hotel,activity,transfer"}
_MEMO_ROUTES = {"plan", "replay", "frontier", "portfolio", "whatif", "backtest", "proof"}


def _saved_proof(dest_id: str, kinds, risk: str):
    """A season replay the engine already computed and saved (frontend/data/proof-*.json). It never changes (the season
    is fixed and so is the simulated past), and tests/test_proof_snapshot.py fails if a saved file and the engine ever
    disagree, so serving it is the same as computing it: instant on a cold free server instead of ~90 s."""
    if risk != "balanced":
        return None
    import json as _json
    name = f"proof-{dest_id}" + (f"-{'-'.join(sorted(kinds))}" if kinds else "") + ".json"
    path = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))), "frontend", "data", name)
    try:
        with open(path, encoding="utf-8") as f:
            return _json.load(f)
    except (OSError, ValueError):
        return None


_KEY_DEFAULTS = {"weeks": "8", "budget": "100", "risk": "balanced", "replay": "0"}


def _norm(v) -> str:
    if isinstance(v, bool):
        return "1" if v else "0"
    v = str(v).strip()
    if v.lower() in ("true", "false"):
        return "1" if v.lower() == "true" else "0"
    try:
        f = float(v)
        return str(int(f)) if f.is_integer() else repr(f)
    except ValueError:
        return v


def _memo_key(route: str, params: dict) -> tuple:
    """The same question asked through either server (FastAPI fills in defaults, the dev server doesn't) gets one key."""
    q = {str(k): _norm(v) for k, v in params.items() if not str(k).startswith("_") and v not in (None, "")}
    q = {k: v for k, v in q.items() if _KEY_DEFAULTS.get(k) != v}
    if q.get("city"):
        q.pop("dest", None)
    p = tuple(sorted(q.items()))
    return (route, str(service._start(params.get("start") or None).date()), p)


def _plain(route: str, params: dict) -> bool:
    if route == "portfolio":         # the Portfolio tab always sends a rupee budget; keep its opening one on disk
        return str(params.get("budget_inr")) in ("30000000", "3e7", "30000000.0")
    return str(params.get("budget", "100")) in ("100", "100.0") and not params.get("budget_inr") and not params.get("shock") and not params.get("price")


class _NotOK(Exception):
    pass


def _ok(res):
    code, out = res
    if code != 200:
        raise _NotOK(res)
    return out

# ---- day snapshots on disk: a restarted server answers the radar and the world map at once ----
# Both are deterministic for a (day, week, set of searched places), so the first answer of the day is written to
# $STOCKSHOCK_CACHE (default backend/var/cache, or the temp dir where the app folder is read-only, as on Vercel)
# and read back by any later process. Files from earlier days are removed as new ones are written.
import hashlib as _hl
import os as _os
import tempfile as _tf
import time as _time


def _snapdir() -> str | None:
    for d in (_os.environ.get("STOCKSHOCK_CACHE"),
              _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), "var", "cache"),
              _os.path.join(_tf.gettempdir(), "stockshock-cache")):
        if not d:
            continue
        try:
            _os.makedirs(d, exist_ok=True)
            probe = _os.path.join(d, ".w")
            with open(probe, "w") as f:
                f.write("1")
            return d
        except OSError:
            continue
    return None


_SNAP = _snapdir()


def _snap(name: str, key: tuple, fn, period: str | None = None):
    """period: what the answer is valid for (a day, or the planning week); old files are removed after 8 days."""
    if not _SNAP:
        return fn()
    day = period or _time.strftime("%Y-%m-%d")
    path = _os.path.join(_SNAP, f"{day}-{name}-{_hl.sha1(repr(key).encode()).hexdigest()[:16]}.json")
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        pass
    val = fn()
    try:
        tmp = path + f".{_os.getpid()}.tmp"
        with open(tmp, "wb") as f:
            f.write(dumps(val))
        _os.replace(tmp, path)
        now = _time.time()
        for old in _os.listdir(_SNAP):
            fp = _os.path.join(_SNAP, old)
            try:
                if old.endswith((".json", ".tmp")) and now - _os.path.getmtime(fp) > 8 * 86400:
                    _os.remove(fp)
            except OSError:
                pass
    except (OSError, TypeError, ValueError):
        pass
    return val


def _num(v, default, cast=float):
    try:
        return cast(v)
    except (TypeError, ValueError):
        return default


def _jsonable(o):
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return float(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    raise TypeError(type(o))


def dumps(obj) -> bytes:
    return json.dumps(obj, default=_jsonable, ensure_ascii=False).encode("utf-8")


def _dest(params: dict):
    custom = params.get("custom")
    if custom:
        custom = {"name": str(custom.get("name", "New city")), "typ": str(custom.get("type", "beach")),
                  "popularity": _num(custom.get("popularity"), 3, int),
                  "price_level": _num(custom.get("price_level"), 1.0),
                  "hub": str(custom.get("hub", "DEL")),
                  "lat": _num(custom.get("lat"), None), "lon": _num(custom.get("lon"), None),
                  "airport": custom.get("airport")}
    return service.resolve(params.get("dest"), custom, city=params.get("city"),
                           hub=params.get("origin") or params.get("hub"))


KINDS = {"flight", "hotel", "activity", "transfer"}


def _kinds(params: dict):
    k = params.get("kinds")
    if not k:
        return None
    k = k if isinstance(k, list) else str(k).split(",")
    k = [x.strip() for x in k if x.strip() in KINDS]
    return k or None


def _ids(params: dict) -> list:
    v = params.get("ids") or params.get("dests") or ""
    v = v if isinstance(v, list) else str(v).split(",")
    return [x.strip() for x in v if x and x.strip()]


def _resolve_many(ids: list) -> list:
    out = []
    for i in ids[:8]:
        out.append(service.resolve(None if i.startswith("w") else i, None, city=i if i.startswith("w") else None))
    return out


def _selftest() -> dict:
    """The /status page: run each subsystem once, time it, and report pass/fail. Read-only, no side effects."""
    import time
    checks = []

    def run(name, fn):
        t0 = time.perf_counter()
        try:
            detail = fn()
            ok = True
        except Exception as e:  # a failed check is a result, not an error
            detail, ok = str(e)[:160], False
        checks.append({"name": name, "ok": ok, "ms": round((time.perf_counter() - t0) * 1000, 1), "detail": detail})

    def size(route, params=None):
        code, out = handle(route, params or {})
        if code != 200:
            raise RuntimeError(out.get("error", f"HTTP {code}"))
        lists = [len(v) for v in out.values() if isinstance(v, list)]
        return f"{max(lists) if lists else len(out)} rows"

    run("catalog", lambda: size("catalog"))
    run("world search (171k cities)", lambda: size("search", {"q": "par"}))
    run("forecast + buy plan (Goa)", lambda: size("plan", {"dest": "goa"}))
    run("radar", lambda: size("radar"))
    run("world atlas (today)", lambda: size("atlas"))
    run("ledger hash chain", lambda: size("ledger/verify"))
    run("live feeds", lambda: size("live"))
    return {"ok": all(c["ok"] for c in checks), "checks": checks,
            "note": "Booking history is simulated (TBO's is not public); cities, airports and distances are real."}


def handle(route: str, params: dict) -> tuple[int, dict]:
    """route: 'catalog' | 'plan' | 'frontier' | 'health'. params: query-string values or JSON body."""
    try:
        if route == "health":
            return 200, {"ok": True}
        if route == "selftest":
            return 200, _selftest()
        if route == "catalog":           # same day + same searched places = same answer, so a restart serves it from disk
            from . import atlas
            import datetime as _dt
            wk = str(service._start(None).date())
            ck = (_dt.date.today().isoformat(), wk, atlas.version())
            if ck not in _CATALOG:
                _CATALOG.clear(); _CATALOG[ck] = _snap("catalog", ck[1:], service.catalog, period=wk)
            return 200, _CATALOG[ck]
        if route == "search":
            from .world import world
            q = str(params.get("q", "")); lim = _num(params.get("limit"), 12, int)
            from .world import fold
            fq = fold(q)
            feat = [{"id": d["id"], "name": d["name"], "region": d["region"], "cc": d.get("cc", ""), "country": d["country"],
                     "lat": d["lat"], "lon": d["lon"], "airport": d["airport"], "airport_name": d.get("airport_name", ""),
                     "featured": True, "type_label": d["type_label"]}
                    for d in service.cat.all_destinations() if fq and len(fq) >= 2 and fold(d["name"]).startswith(fq)]
            res = world().search(q, lim)
            names = {(f["name"].lower(), f["country"]) for f in feat}
            res = [r for r in res if (r["name"].lower(), r["country"]) not in names]
            return 200, {"results": (feat + res)[:lim]}
        if route == "nearest":
            from .world import world
            w = world(); i = w.nearest(_num(params.get("lat"), 0.0), _num(params.get("lon"), 0.0))
            return 200, {"city": w.brief(i) if i is not None else None}
        if route == "city":
            from .world import world
            w = world()
            return 200, w.profile(w.get(params.get("id", "")), params.get("hub"))
        if route in _MEMO_ROUTES and not params.get("custom"):
            mk = _memo_key(route, params)
            hit = _MEMO.get(mk)
            if hit is not None:
                _MEMO.move_to_end(mk)
                return 200, hit
            calc = lambda: handle("_" + route, params)
            try:
                code, out = (200, _snap(route, mk, lambda: _ok(calc()), period=mk[1])) if _plain(route, params) else calc()
            except _NotOK as e:
                code, out = e.args[0]
            if code == 200:
                _MEMO[mk] = out
                if len(_MEMO) > 256:
                    _MEMO.popitem(last=False)
            return code, out
        if route.startswith("_") and route[1:] in _MEMO_ROUTES:
            route = route[1:]
        if route == "plan":
            with _LOCK:
                return 200, service.plan(_dest(params), start=params.get("start") or None,
                                     weeks=_num(params.get("weeks"), 8, int),
                                     budget_pct=_num(params.get("budget"), 100),
                                     risk=str(params.get("risk", "balanced")),
                                     replay=str(params.get("replay", "0")) in ("1", "true", "True"),
                                     kinds=_kinds(params), budget_inr=_num(params.get("budget_inr"), None) or None)
        if route == "proof/cities":
            saved = _saved_proof("cities", None, "balanced")
            if saved is not None:
                return 200, saved

            def runner_for(d):
                def one(start):
                    with _LOCK:
                        return service.replay_check(d, start, 8, 100, "balanced", None)
                return one
            return 200, service.proof_cities(runner_for)
        if route == "proof":
            d, kinds, risk = _dest(params), _kinds(params), str(params.get("risk", "balanced"))
            saved = _saved_proof(d["id"], kinds, risk)
            if saved is not None:            # the engine's own answer, written by others/build_proof.py and checked by a test
                return 200, saved

            def one(start):                  # the engine lock is taken per window, so the console never waits a whole season
                with _LOCK:
                    return service.replay_check(d, start, 8, 100, risk, kinds)
            return 200, service.season_proof(d, kinds=kinds, risk=risk, runner=one)
        if route == "portfolio":
            with _LOCK:
                return 200, service.portfolio(_resolve_many(_ids(params)), budget_inr=_num(params.get("budget_inr"), 5_000_000),
                                              start=params.get("start") or None, weeks=_num(params.get("weeks"), 8, int),
                                              risk=str(params.get("risk", "balanced")), kinds=_kinds(params))
        if route == "warm":
            ids = _ids(params)
            if not ids:                      # what the command centre shows first goes first, then the forecasts
                from .world import world
                world()                      # the 171k-city search table (from its pickle when there is one)
                handle("catalog", {})        # also loads the 171k-city table that search uses
                handle("radar", {})          # the Overview's alerts and the Radar tab
                handle("atlas", {})          # the Overview's world map
                handle("radar", {"limit": 8})   # the landing's and Overview's short list
                handle("radar", {"weeks": "8", "limit": "30"})   # the Radar and Portfolio tabs' list
                handle("portfolio", dict(DEFAULT_PORTFOLIO))
                for p in DEFAULT_PLANS:          # each module's first screen, exactly as the console asks for it
                    for r in ("plan", "replay", "frontier"):
                        handle(r, dict(p))
                handle("proof", {"dest": "goa"})   # the landing's and the ad's proof figures
            out = service.warm(_resolve_many(ids) if ids else None, weeks=_num(params.get("weeks"), 8, int))
            _trim()
            return 200, out
        if route == "radar":
            ids = _ids(params)
            from . import atlas
            key = (tuple(ids), str(service._start(params.get("start") or None).date()), _num(params.get("weeks"), 8, int),
                   tuple(_kinds(params) or ()), _num(params.get("limit"), 25, int), "" if ids else atlas.version())
            if key not in _RADAR:          # deterministic for a given week (and set of searched places), so computed once
                def calc():
                    dests = _resolve_many(ids) if ids else service.cat.all_destinations() + atlas.dests()
                    with _LOCK:
                        return service.radar(dests, start=params.get("start") or None, weeks=key[2],
                                             kinds=_kinds(params), limit=key[4])
                _RADAR[key] = calc() if ids else _snap("radar", key, calc, period=key[1])   # valid for its planning week
                if len(_RADAR) > 64:
                    _RADAR.pop(next(iter(_RADAR)))
            return 200, _RADAR[key]
        if route == "replay":
            with _LOCK:
                return 200, service.replay_check(_dest(params), start=params.get("start") or None,
                                             weeks=_num(params.get("weeks"), 8, int),
                                             budget_pct=_num(params.get("budget"), 100),
                                             risk=str(params.get("risk", "balanced")), kinds=_kinds(params),
                                             budget_inr=_num(params.get("budget_inr"), None) or None)
        if route == "frontier":
            with _LOCK:
                return 200, service.frontier(_dest(params), start=params.get("start") or None,
                                         weeks=_num(params.get("weeks"), 8, int),
                                         budget_pct=_num(params.get("budget"), 100), kinds=_kinds(params),
                                         budget_inr=_num(params.get("budget_inr"), None) or None)
        if route in ("whatif", "backtest"):
            from . import extras
            common = dict(start=params.get("start") or None, weeks=_num(params.get("weeks"), 8, int),
                          budget_pct=_num(params.get("budget"), 100), risk=str(params.get("risk", "balanced")),
                          kinds=_kinds(params), budget_inr=_num(params.get("budget_inr"), None) or None)
            with _LOCK:
                if route == "whatif":
                    return 200, extras.whatif(_dest(params), shock_pct=_num(params.get("shock"), 0.0),
                                              price_pct=_num(params.get("price"), 0.0), **common)
                return 200, extras.backtest(_dest(params), **common)
        if route == "metrics":
            from .extras import METRICS
            return 200, METRICS
        if route == "live":
            from . import live
            if str(params.get("city") or "").startswith("w"):
                from . import atlas
                try:
                    atlas.add(str(params.get("city")))
                except ValueError:
                    pass
            return 200, live.city_live(params.get("lat"), params.get("lon"), params.get("cc"))
        if route.startswith("ledger"):
            from . import ledger
            sub = route[len("ledger"):].strip("/")
            if sub == "":
                return 200, ledger.summary(_num(params.get("limit"), 60, int))
            if sub == "verify":
                return 200, ledger.verify()
            if sub in ("hold", "commit", "cancel", "reconcile"):
                from . import auth, guard
                user = auth.whoami(params.get("_auth") or params.get("token"))
                if not user:
                    return 401, {"error": "Sign in (or press the 1-click judge demo) to book into the ledger."}
                guard.take("ledger_user", user["email"])
                if sub == "hold" and _num(params.get("amount_inr"), 0) > 1e9:     # ₹100 Cr per line: a typo, not a pre-buy
                    raise ValueError("amount too large for one order line")
            if sub == "hold":
                return 200, ledger.hold(str(params.get("idem", "")), str(params.get("ref", "")), params.get("amount_inr", 0),
                                        str(params.get("kind", "")), str(params.get("where", "")),
                                        {k: params.get(k) for k in ("item", "week", "units", "mod") if params.get(k) is not None})
            if sub == "commit":
                return 200, ledger.commit(str(params.get("ref", "")))
            if sub == "cancel":
                return 200, ledger.cancel(str(params.get("ref", "")))
            if sub == "reconcile":
                o = params.get("orders") or []
                return 200, ledger.reconcile(o if isinstance(o, list) else [])
        if route == "atlas":
            from . import atlas
            import datetime as _dt
            wk = _num(params.get("weeks"), 8, int)
            key = (_dt.date.today().isoformat(), atlas.version(), wk)
            if key not in _ATLAS:
                def calc():
                    with _LOCK:
                        return atlas.today(service, service.cat, weeks=wk)
                _ATLAS.clear(); _ATLAS[key] = _snap("atlas", key, calc)
            return 200, _ATLAS[key]
        if route == "atlas/add":
            from . import atlas
            return 200, atlas.add(str(params.get("id", "")))
        if route.startswith("auth/"):
            from . import auth
            sub = route[5:]
            import os
            # behind a proxy/host (Render, a tunnel) set SS_PUBLIC_URL=https://your.domain so redirect URIs match the provider setup
            origin = str(os.environ.get("SS_PUBLIC_URL") or params.get("_origin") or "http://localhost:8000").rstrip("/")
            if sub == "config":
                return 200, auth.config()
            if sub == "signup":
                return 200, auth.signup(params.get("email"), params.get("password"), params.get("name"))
            if sub == "login":
                return 200, auth.login(params.get("email"), params.get("password"))
            if sub == "me":
                return 200, auth.me(params.get("token"))
            if sub == "logout":
                return 200, auth.logout(params.get("token"))
            if sub == "forgot":
                return 200, auth.forgot(params.get("email"), ip=str(params.get("_ip", "")))
            if sub == "demo":
                return 200, auth.demo_session(ip=str(params.get("_ip", "")))
            if sub == "reset":
                return 200, auth.reset(params.get("email"), params.get("code"), params.get("password"))
            if sub == "phone/start":
                return 200, auth.phone_start(params.get("phone"), ip=str(params.get("_ip", "")))
            if sub == "phone/verify":
                return 200, auth.phone_verify(params.get("phone"), params.get("code"), params.get("name"))
            if sub == "google":
                return 200, auth.google_id_token(params.get("credential"))
            m = re.fullmatch(r"oauth/(google|microsoft|github|apple)/(start|callback)", sub)
            if m:
                cb = f"{origin}/api/auth/oauth/{m.group(1)}/callback"
                if m.group(2) == "start":
                    return 200, auth.oauth_start(m.group(1), cb)
                return 200, auth.oauth_callback(m.group(1), params.get("code"), params.get("state"), cb, params.get("user"))
        if route.startswith("notify"):
            from . import notify
            notify.start()
            if route == "notify/status":
                return 200, notify.status()
            if route == "notify":
                # alerts cost money and reach real people, so: a signed-in account, its own verified contacts only
                # (whatever the request asks for), per-account and site-wide caps, and a fixed prefix on every message
                from . import auth, guard
                user = auth.whoami(params.get("_auth") or params.get("token"))
                if not user:
                    return 401, {"error": "Sign in to send alerts. They go to your own verified email or phone."}
                guard.take("alert_user_min", user["email"]); guard.take("alert_user_day", user["email"]); guard.take("alert_day")
                to = guard.verified_contacts(user)
                only = params.get("only") if isinstance(params.get("only"), list) else None
                text = "STOCKSHOCK: " + " ".join(str(params.get("text", "")).split())[:240]
                out = notify.enqueue(str(params.get("event", "test"))[:40], text,
                                     params.get("data") if isinstance(params.get("data"), dict) else {}, to, only)
                out["sent_to"] = sorted(to)
                if not to:
                    out["note"] = ("This account has no verified email or phone, so alerts are recorded but not sent. "
                                   "Sign in with Google (email) or a phone code (SMS, WhatsApp) to receive them.")
                return 200, out
        return 404, {"error": f"unknown route '{route}'"}
    except ValueError as e:
        return 400, {"error": str(e)}
    except Exception as e:  # noqa: BLE001
        from .guard import Limited
        if isinstance(e, Limited):
            return 429, {"error": str(e)}
        raise
