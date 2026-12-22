"""The STOCKSHOCK service: everything the website's API returns, as plain Python functions.

    catalog()                 -> featured destinations, season types, Indian hubs
    plan(dest, ...)           -> forecast + recommended prices + buy plan + KPIs + stress test for one destination
    portfolio(dests, ...)     -> one rupee budget split across several destinations, products and weeks
    radar(dests, ...)         -> ranked opportunities: where, what and when to pre-buy, with the signals behind them
    frontier(dest, ...)       -> best profit at each risk level (the "investment portfolio" curve)
    replay_check(dest, ...)   -> the same weeks one year earlier, scored on what actually sold
"""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from functools import lru_cache

import numpy as np
import pandas as pd

from . import catalog as cat
from .data import FEST_BY_WEEK, history, price_index
from .forecast import fit_predict, sample_scenarios
from .optimize import BLOCK, evaluate, live_availability, solve

N_SCEN = 60
# Risk appetite changes the goal, not just a cap:
#   careful  = protect the downside: worst-5% loss capped 35% below today's, and every rupee of CVaR is penalised
#   balanced = no worse a worst case than today, with a mild penalty on downside risk
#   bold     = chase expected profit: no cap, no penalty
RISK = {"careful": {"cap": -0.35, "w": 1.2}, "balanced": {"cap": 0.0, "w": 0.25}, "bold": {"cap": None, "w": 0.0}}
RISK_LEVELS = {k: v["cap"] for k, v in RISK.items()}
# price elasticity of demand by product (how much demand falls when the price rises 1%); peaks are less elastic
# (B2B travel is a crowded marketplace: agents compare suppliers, so demand reacts strongly to price)
ELASTICITY = {"hotel": 5.0, "flight": 4.5, "activity": 5.5, "transfer": 5.0}
PRICE_GRID = np.array([0.92, 0.95, 0.98, 1.0, 1.03, 1.06, 1.1, 1.15])
STRESS = [-0.3, -0.15, 0.0, 0.15, 0.3]


def next_monday(d: date | None = None) -> pd.Timestamp:
    d = d or date.today()
    return pd.Timestamp(d + timedelta(days=(7 - d.weekday()) % 7 or 7))


def catalog() -> dict:
    from .world import HUBS
    from . import atlas
    try:
        extra = [{k: d.get(k) for k in ("id", "name", "region", "country", "cc", "lat", "lon", "type", "type_label", "popularity",
                                         "price_level", "hub", "airport", "airport_name", "flight_km", "hub_city", "hub_lat", "hub_lon",
                                         "searched")} | {"featured": False, "atlas": True, "continent": atlas.continent(d)} for d in atlas.dests()]
    except Exception:  # noqa: BLE001 - the featured list alone still works
        extra = []
    return {"destinations": cat.all_destinations() + extra,
            "hubs": [{"code": k, "city": v[0]} for k, v in HUBS.items()],
            "types": [{"id": k, "label": v["label"], "season": v["m"]} for k, v in cat.SEASONS.items()],
            "default_start": next_monday().strftime("%Y-%m-%d")}


@lru_cache(maxsize=640)   # every atlas place + the featured ones fit, so the radar never recomputes a history
def _history_cached(did: str, dest_key: tuple, until: str) -> pd.DataFrame:
    dest = dict(dest_key)
    return history(dest, cat.products_for(dest), cat.seed_for(did), pd.Timestamp(until))


def _key(dest: dict) -> tuple:
    return tuple(sorted((k, v) for k, v in dest.items() if not isinstance(v, (list, dict))))


def _history(dest: dict, until: pd.Timestamp) -> pd.DataFrame:
    return _history_cached(dest["id"], _key(dest), until.strftime("%Y-%m-%d")).copy()


def _round(x):
    return np.round(np.asarray(x, float) / BLOCK) * BLOCK


def _pricing(items: pd.DataFrame) -> pd.DataFrame:
    """Recommended selling price per product-week: the markup that maximises margin x demand,
    with demand reacting to price (elasticity) and peak weeks reacting less."""
    seg = items["segment"].to_numpy()
    e = np.array([ELASTICITY.get(k, 1.6) for k in items["kind"]]) * np.where(seg == "business", 0.6, 1.0)
    hot = (items["p50"] / np.maximum(items["typical"], 1)).to_numpy()
    e = e * np.where(hot > 1.25, 0.6, np.where(hot < 0.8, 1.3, 1.0))
    list_p, cost = items["sell_list"].to_numpy(float), items["unit_cost"].to_numpy(float)
    m = PRICE_GRID[None, :]
    value = (m * list_p[:, None] - cost[:, None]) * m ** (-e[:, None])
    best = PRICE_GRID[np.argmax(value, axis=1)]
    items["price_mult"] = best
    items["demand_mult"] = best ** (-e)
    items["sell_price"] = np.round(list_p * best / 10) * 10
    return items


def _window(df: pd.DataFrame, start: pd.Timestamp, weeks: int, seed: int, dest: dict):
    """Forecast `weeks` weeks from `start` using only data before it, price it, and build the decision table."""
    end = start + pd.Timedelta(weeks=weeks)
    test = fit_predict(df[df["week"] < end], start.strftime("%Y-%m-%d"))
    items = test.sort_values(["product_id", "week"]).reset_index(drop=True)
    seg = {p["name"]: p["segment"] for p in cat.products_for(dest)}
    items["segment"] = items["product"].map(seg).fillna("leisure")
    last_year = df[(df["week"] < start) & (df["week"] >= start - pd.Timedelta(weeks=52))]
    typical = last_year.groupby("product")["demand"].mean()
    month_avg = last_year.groupby(["product", last_year["week"].dt.month])["demand"].mean()
    items["typical"] = items["product"].map(typical).to_numpy()
    items["q_today"] = _round([month_avg.get((p, m), typical[p]) for p, m in zip(items["product"], items["week"].dt.month)])
    items["avail"] = live_availability(items["p50"].to_numpy(), items["typical"].to_numpy())
    # procurement prices move with the season; only the expected (seasonal) index is known in advance
    items["price_idx"] = [float(price_index(k, [s])[0]) for k, s in zip(items["kind"], items["season_factor"])]
    items["unit_cost"] = np.round(items["unit_cost"] * items["price_idx"] / 10) * 10
    items["live_buy_cost"] = np.round(items["live_buy_cost"] * items["price_idx"] / 10) * 10
    items["sell_list"] = np.round(items["sell_price"] * items["price_idx"] / 10) * 10
    # signals from last year and the last few weeks
    yr = pd.Timedelta(weeks=52)
    look = df.set_index(["product", "week"])
    get = lambda col, p, w, d=None: look[col].get((p, w), d)
    items["last_year"] = [None if get("demand", p, w - yr) is None else int(get("demand", p, w - yr)) for p, w in zip(items["product"], items["week"])]
    items["searches_ly"] = [float(get("searches_6w_ahead", p, w - yr, 0)) for p, w in zip(items["product"], items["week"])]
    items["sold_out_ly"] = [int(get("sold_out", p, w - yr, 0)) for p, w in zip(items["product"], items["week"])]
    recent = df[(df["week"] < start) & (df["week"] >= start - pd.Timedelta(weeks=8))]
    recent_ly = df[(df["week"] < start - yr) & (df["week"] >= start - yr - pd.Timedelta(weeks=8))]
    ltb = recent.groupby("product")["searches_6w_ahead"].sum() / recent.groupby("product")["bookings_gross"].sum().clip(lower=1)
    ltb_ly = recent_ly.groupby("product")["searches_6w_ahead"].sum() / recent_ly.groupby("product")["bookings_gross"].sum().clip(lower=1)
    items["look_to_book"] = items["product"].map(ltb).fillna(0).round(1)
    items["ltb_change"] = items["product"].map(((ltb / ltb_ly) - 1) * 100).fillna(0).round(0)
    canc = last_year.groupby("product")["cancellations"].sum() / last_year.groupby("product")["bookings_gross"].sum().clip(lower=1)
    items["cancel_rate"] = items["product"].map(canc).fillna(0.08)
    items = _pricing(items)
    for c in ("p10", "p50", "p90"):
        items[c + "_list"] = items[c]
        items[c] = items[c] * items["demand_mult"]
    items["max_units"] = np.ceil(items["p90"] * 1.6 + 10)
    items["exp_cancellations"] = np.round(items["p50"] / (1 - items["cancel_rate"]) * items["cancel_rate"])
    rng = np.random.default_rng(seed)
    base = items.assign(p10=items["p10_list"], p50=items["p50_list"], p90=items["p90_list"])
    scen_base = np.vstack([sample_scenarios(r, N_SCEN, rng) for _, r in base.iterrows()]) if len(items) else np.zeros((0, N_SCEN))
    scen = np.round(scen_base * items["demand_mult"].to_numpy()[:, None])
    today = items.assign(sell_price=items["sell_list"])     # today's rule: rate-card price, no repricing
    return items, scen, today, scen_base


@lru_cache(maxsize=64)
def _window_cached(dkey: tuple, start: str, weeks: int, seed: int):
    dest = dict(dkey)
    start_ts = pd.Timestamp(start)
    df = _history(dest, start_ts + pd.Timedelta(weeks=weeks))
    return (df,) + _window(df, start_ts, weeks, seed, dest)


def _get_window(dest: dict, start_ts: pd.Timestamp, weeks: int, kinds=None, year_back: bool = False):
    """Forecast + scenarios for a window, computed once and reused for every risk, budget and module view."""
    s = start_ts - pd.Timedelta(weeks=52) if year_back else start_ts
    seed = cat.seed_for(dest["id"]) % (997 if year_back else 10_000) + (0 if year_back else start_ts.dayofyear)
    df, items, scen, today, scen_base = _window_cached(_key(dest), s.strftime("%Y-%m-%d"), int(weeks), seed)
    if kinds:
        m = items["kind"].isin(kinds).to_numpy()
        if not m.any():
            raise ValueError(f"no {', '.join(kinds)} products for this destination")
        items, scen, today, scen_base = items[m].reset_index(drop=True), scen[m], today[m].reset_index(drop=True), scen_base[m]
    return df, items.copy(), scen, today.copy(), scen_base


def _start(start: str | None) -> pd.Timestamp:
    s = pd.Timestamp(start) if start else next_monday()
    return s - pd.Timedelta(days=s.weekday())


def _today_q(items: pd.DataFrame, budget_inr: float | None) -> np.ndarray:
    """Today's rule, held to the same rupee budget: every line scaled down evenly if it would overspend."""
    q = items["q_today"].to_numpy(float)
    spend = float((items["unit_cost"].to_numpy(float) * q).sum())
    return _round(q * budget_inr / spend) if budget_inr and spend > budget_inr else q


SERVE_MARGINS = (0.01, 0.025, 0.04)


def _optimise(W, budget_pct: float, risk: str, budget_inr: float | None = None, q_today=None):
    items, scen, today_items, scen_base = W
    q_today = _today_q(items, budget_inr) if q_today is None else q_today
    today = evaluate(today_items, q_today, scen_base)
    budget = float(budget_inr) if budget_inr else today["spend"] * budget_pct / 100
    cfg = RISK.get(risk, RISK["balanced"])
    cap = None if cfg["cap"] is None else today["cvar95_loss"] + cfg["cap"] * abs(today["cvar95_loss"])
    w = cfg["w"] or None
    base = evaluate(items, q_today, scen)
    # availability floor: serve at least the same share of demand as today's rule does, so the extra profit never comes
    # from turning agents' customers away (a small margin covers rounding the plan to blocks of 5)
    rate = float(today["served_units"]) / max(float(today["demand_units"]), 1)

    def ok(r):
        if "exp_profit" not in r:
            return False
        share = float(r["served_units"]) / max(float(r["demand_units"]), 1)
        return r["exp_profit"] >= today["exp_profit"] and share >= rate - 1e-6

    res = None
    for m in SERVE_MARGINS:                 # rounding to blocks of 5 can cost a little service, so tighten until it holds
        floor = rate * (1 + m) * float(base["demand_units"])
        for c in (cap, None):
            res = solve(items, scen, budget=budget, risk_cap=c, risk_weight=w, time_limit=8, relax=True, min_served=floor)
            if "exp_profit" in res:
                break
        if ok(res):
            break
    if "exp_profit" not in res:
        for c in (cap, None):
            res = solve(items, scen, budget=budget, risk_cap=c, risk_weight=w, time_limit=8, relax=True)
            if "exp_profit" in res:
                break
    # safety net: the plan must never be worse than today's rule as it runs today (rate-card prices, same futures),
    # in expected profit or in the share of demand served; if it would be, today's rule itself is what ships
    if "exp_profit" in res:
        if not ok(res):
            if ok(base) and (cap is None or base["cvar95_loss"] <= cap):     # today's quantities at our prices still win
                res = {**res, **base, "q": np.asarray(q_today, float), "fallback": True}
            else:                                                           # nothing beats today's rule: ship it as is
                res = {**res, **today, "q": np.asarray(q_today, float), "fallback": True, "rate_card": True}
    return res, today, budget


def _settle(W, res):
    """The lines and futures a result is scored on: ours (repriced), or the rate card when the safety net shipped
    today's rule unchanged."""
    items, scen, today_items, scen_base = W
    if not res.get("rate_card"):
        return items, scen
    return items.assign(sell_price=items["sell_list"], price_mult=1.0, demand_mult=1.0,
                        p10=items["p10_list"], p50=items["p50_list"], p90=items["p90_list"]), scen_base


def _drivers(r) -> list[str]:
    out = []
    if r["festival"]:
        out.append(r["festival"])
    if r["sold_out_ly"]:
        out.append("sold out this week last year")
    sf = r["season_factor"]
    if sf >= 1.3:
        out.append("peak season")
    elif sf <= 0.7:
        out.append("low season")
    if r["searches_ly"] > 0:
        ch = (r["searches_6w_ahead"] / r["searches_ly"] - 1) * 100
        if abs(ch) >= 12:
            out.append(f"searches {ch:+.0f}% vs last year")
    if abs(r["ltb_change"]) >= 10:
        out.append(f"look-to-book {r['ltb_change']:+.0f}%")
    if r["price_idx"] <= 0.95:
        out.append(f"cheap buy price ({(r['price_idx'] - 1) * 100:+.0f}%)")
    elif r["price_idx"] >= 1.08:
        out.append(f"peak buy price ({(r['price_idx'] - 1) * 100:+.0f}%)")
    if r["avail"] <= 0.45:
        out.append("suppliers likely to sell out")
    return out[:4]


def _decide(r) -> tuple[str, str]:
    q, p50, today = r["q"], r["p50"], r["q_today"]
    unit = {"hotel": "nights", "flight": "seats", "transfer": "seats", "activity": "passes"}[r["kind"]]
    pm = (r["price_mult"] - 1) * 100
    price = f" Sell at ₹{r['sell_price']:,.0f}" + (f" ({pm:+.0f}% vs rate card)." if abs(pm) >= 1 else " (rate card).")
    if q <= 0:
        return "SKIP", f"Buy live instead: margin doesn't cover the risk of {p50:.0f} {unit} going unsold." + price
    if q < 0.6 * p50:
        why = "prices are at a seasonal high" if r["price_idx"] >= 1.08 else "demand is still uncertain"
        return "WAIT", f"Lock {q:.0f} {unit} now and buy the rest live: {why}." + price
    diff = q - today
    tail = f"{abs(diff):.0f} more than today's rule" if diff > 0 else (f"{abs(diff):.0f} fewer than today's rule" if diff < 0 else "same as today's rule")
    return "BUY", f"Pre-buy {q:.0f} {unit} ({tail}); likely demand {p50:.0f} after ~{r['exp_cancellations']:.0f} cancellations." + price


def _kpis(e: dict) -> dict:
    return {"expected_profit": round(e["exp_profit"]), "worst5_loss": round(e["cvar95_loss"]),
            "spend": round(e["spend"]), "unsold_units": round(float(e["unsold_units"]), 1),
            "served_pct": round(100 * float(e["served_units"]) / max(float(e["demand_units"]), 1), 1),
            "lost_units": round(float(e["lost_units"]), 1),
            "roi_pct": round(100 * e["exp_profit"] / max(e["spend"], 1), 1)}


def resolve(dest_id: str | None, custom: dict | None, city: str | None = None, hub: str | None = None) -> dict:
    if custom:
        return cat.custom_destination(**custom)
    if city or (dest_id and str(dest_id).startswith("w")):
        from .world import world
        w = world()
        d = w.profile(w.get(city or dest_id), hub)
        d["type_label"] = cat.SEASONS.get(d["type"], {}).get("label", d["type"])
        return d
    d = cat.find(dest_id or "goa")
    if not d:
        raise ValueError(f"unknown destination '{dest_id}'")
    if hub and hub.upper() != d["hub"]:
        d = cat.destination(next(x for x in cat.DESTINATIONS if x[0] == d["id"])[:9] + (hub.upper(),))
    d["type_label"] = cat.SEASONS[d["type"]]["label"]
    return d


def _annotate(items: pd.DataFrame, q) -> pd.DataFrame:
    items["q"] = q
    acts = [(_decide(r), _drivers(r)) for _, r in items.iterrows()]
    items["action"] = [a[0][0] for a in acts]
    items["reason"] = [a[0][1] for a in acts]
    items["drivers"] = [a[1] for a in acts]
    return items


def _week_rows(g: pd.DataFrame) -> list[dict]:
    return [{"week": r.week.strftime("%Y-%m-%d"), "p10": round(r.p10), "p50": round(r.p50), "p90": round(r.p90),
             "last_year": r.last_year, "q": int(r.q), "q_today": int(r.q_today), "action": r.action, "reason": r.reason,
             "drivers": r.drivers, "festival": r.festival, "unit_cost": int(r.unit_cost), "sell_price": int(r.sell_price),
             "sell_list": int(r.sell_list), "price_change_pct": round((r.price_mult - 1) * 100), "price_idx": round(r.price_idx, 3),
             "cancellations": int(r.exp_cancellations), "sold_out_ly": int(r.sold_out_ly)}
            for r in g.itertuples()]


def _stress(items, q, today_items, q_today, scen, scen_base) -> list[dict]:
    """Profit if demand comes in 30% below ... 30% above the forecast, for both plans."""
    out = []
    for s in STRESS:
        a = evaluate(items, q, np.round(scen * (1 + s)))
        b = evaluate(today_items, q_today, np.round(scen_base * (1 + s)))
        out.append({"shock_pct": round(s * 100), "stockshock": round(a["exp_profit"]), "today": round(b["exp_profit"]),
                    "stockshock_unsold": round(float(a["unsold_units"])), "today_unsold": round(float(b["unsold_units"]))})
    return out


def plan(dest: dict, start: str | None = None, weeks: int = 8, budget_pct: float = 100,
         risk: str = "balanced", replay: bool = False, kinds: list | None = None, budget_inr: float | None = None) -> dict:
    t0 = time.time()
    weeks = int(min(max(weeks, 2), 12))
    budget_pct = float(min(max(budget_pct, 40), 160))
    start_ts = _start(start)
    df, items, scen, today_items, scen_base = _get_window(dest, start_ts, weeks, kinds)
    W = (items, scen, today_items, scen_base)
    items["q_today"] = _today_q(items, budget_inr)
    res, today, budget = _optimise(W, budget_pct, risk, budget_inr)
    items, scen = _settle(W, res)
    items = _annotate(items, res["q"])
    compare = {}
    for rk in RISK:
        r2 = res if rk == risk else _optimise(W, budget_pct, rk, budget_inr)[0]
        compare[rk] = {**_kpis(r2), "units": int(np.sum(r2["q"]))}
    dest = {**dest, "type_label": cat.SEASONS[dest["type"]]["label"], "season": cat.SEASONS[dest["type"]]["m"]}
    products = []
    for name, g in items.groupby("product", sort=False):
        products.append({"name": name, "kind": g["kind"].iloc[0], "segment": g["segment"].iloc[0],
                         "unit_cost": int(g["unit_cost"].mean()), "sell_price": int(g["sell_price"].mean()),
                         "cancel_rate": round(float(g["cancel_rate"].iloc[0]) * 100, 1),
                         "look_to_book": float(g["look_to_book"].iloc[0]), "ltb_change": float(g["ltb_change"].iloc[0]),
                         "weeks": _week_rows(g)})
    signals = {"look_to_book": round(float(items["look_to_book"].mean()), 1), "ltb_change": round(float(items["ltb_change"].mean())),
               "cancel_rate": round(float(items["cancel_rate"].mean()) * 100, 1),
               "sold_out_weeks_ly": int(items.groupby("week")["sold_out_ly"].max().sum()),
               "search_momentum": round(float((items["searches_6w_ahead"].sum() / max(items["searches_ly"].sum(), 1) - 1) * 100)),
               "price_idx": [round(float(x), 3) for x in items.groupby("week")["price_idx"].mean()],
               "avg_price_change": round(float((items["price_mult"] - 1).mean() * 100), 1)}
    out = {"destination": dest, "start": start_ts.strftime("%Y-%m-%d"), "weeks": weeks,
           "budget_pct": budget_pct, "risk": risk, "budget": round(budget), "budget_inr": budget_inr, "kinds": kinds or [],
           "kpis": {"stockshock": _kpis(res), "today": _kpis(today)},
           "products": products, "scenarios": N_SCEN, "risk_compare": compare, "signals": signals,
           "stress": _stress(items, res["q"], today_items, items["q_today"].to_numpy(), scen, scen_base)}
    if replay:
        out["replay"] = replay_check(dest, start_ts.strftime("%Y-%m-%d"), weeks, budget_pct, risk, kinds)
    out["seconds"] = round(time.time() - t0, 2)
    return out


def replay_check(dest: dict, start: str | None = None, weeks: int = 8, budget_pct: float = 100,
                 risk: str = "balanced", kinds: list | None = None, budget_inr: float | None = None) -> dict:
    """Same window one year earlier, planned with data available then, scored on what really happened."""
    start_ts = _start(start)
    _, items, scen, today_items, scen_base = _get_window(dest, start_ts, int(weeks), kinds, year_back=True)
    res, _, _ = _optimise((items, scen, today_items, scen_base), float(budget_pct), risk, budget_inr)
    items, scen = _settle((items, scen, today_items, scen_base), res)
    actual_base = items["demand"].to_numpy(float)[:, None]
    actual = np.round(actual_base * items["demand_mult"].to_numpy()[:, None])   # what would have sold at our prices
    ss = evaluate(items, res["q"], actual)
    q_td = _today_q(items, budget_inr)
    td = evaluate(today_items, q_td, actual_base)   # same rupee budget for both
    # a stronger baseline: STOCKSHOCK's own forecast with no optimiser — buy the likely demand (P50) of every line,
    # held to the same budget as today's rule and sold at the rate card. The gap to it is what the optimiser adds.
    cost = items["unit_cost"].to_numpy(float)
    q_sm = _round(np.clip(items["p50_list"].to_numpy(float), 0, None))
    cap, spend_sm = float((cost * q_td).sum()), float((cost * q_sm).sum())
    if spend_sm > cap > 0:
        q_sm = _round(q_sm * cap / spend_sm)
    sm = evaluate(today_items, q_sm, actual_base)
    return {"start": (start_ts - pd.Timedelta(weeks=52)).strftime("%Y-%m-%d"),
            "stockshock": {**_kpis(ss), "unsold_cost": round(ss["unsold_cost"])},
            "today": {**_kpis(td), "unsold_cost": round(td["unsold_cost"])},
            "smart": {**_kpis(sm), "unsold_cost": round(sm["unsold_cost"])}, "gain_vs_smart": round(ss["exp_profit"] - sm["exp_profit"]),
            "profit_gain": round(ss["exp_profit"] - td["exp_profit"]),
            "unsold_cut_units": round(float(td["unsold_units"] - ss["unsold_units"]), 1)}


# the proof season: fixed dates, so the figures quoted in the deck, document and video always match the live site
SEASON = {"label": "2025–26", "start": "2025-09-01", "end": "2026-08-31"}


def season_proof(dest: dict, kinds: list | None = None, risk: str = "balanced", runner=None) -> dict:
    """Replay a whole past season, planned week by week with only the data available then, scored on what sold.

    blocks: back-to-back 8-week windows (48 weeks, no week counted twice) -> season totals.
    windows: an 8-week window starting every 2 weeks -> how often the plan beat today's rule."""
    s0, end = pd.Timestamp(SEASON["start"]), pd.Timestamp(SEASON["end"])
    yr = pd.Timedelta(weeks=52)
    run = runner or (lambda st: replay_check(dest, st, 8, 100, risk, kinds))
    starts = []
    ws = s0
    while ws + pd.Timedelta(weeks=8) <= end + pd.Timedelta(days=1):
        starts.append(ws); ws += pd.Timedelta(weeks=2)
    wins = [run((w + yr).strftime("%Y-%m-%d")) for w in starts]
    blocks = wins[0::4][:6]          # every 4th window is back-to-back with the last: 6 x 8 = 48 weeks, none counted twice
    tot = lambda rs, side, k: float(sum(r[side][k] for r in rs))
    pct = lambda a, b: round((a - b) / abs(b) * 100, 1) if b else None
    served = lambda side: round(sum(r[side]["served_pct"] * r[side]["spend"] for r in blocks) / max(tot(blocks, side, "spend"), 1), 1)
    gains = [r["profit_gain"] for r in wins]
    ss_p, td_p = tot(blocks, "stockshock", "expected_profit"), tot(blocks, "today", "expected_profit")
    sm_p = tot(blocks, "smart", "expected_profit")
    sg = [r["gain_vs_smart"] for r in wins]
    return {"season": SEASON, "destination": {"id": dest["id"], "name": dest["name"]}, "risk": risk, "kinds": kinds or [],
            "season_total": {"stockshock_profit": round(ss_p), "today_profit": round(td_p), "profit_uplift_pct": pct(ss_p, td_p),
                             "stockshock_spend": round(tot(blocks, "stockshock", "spend")), "today_spend": round(tot(blocks, "today", "spend")),
                             "spend_change_pct": pct(tot(blocks, "stockshock", "spend"), tot(blocks, "today", "spend")),
                             "unsold_cost_change_pct": pct(tot(blocks, "stockshock", "unsold_cost"), tot(blocks, "today", "unsold_cost")),
                             "smart_profit": round(sm_p), "profit_uplift_vs_smart_pct": pct(ss_p, sm_p),
                             "extra_profit_per_cr_spend": round((ss_p - td_p) / max(tot(blocks, "today", "spend"), 1) * 1e7),
                             "weeks": 48},
            "vs_smart": {"won": sum(g > 0 for g in sg), "tied": sum(g == 0 for g in sg), "lost": sum(g < 0 for g in sg)},
            "windows": {"n": len(wins), "won": sum(g > 0 for g in gains), "tied": sum(g == 0 for g in gains),
                        "lost": sum(g < 0 for g in gains), "median_gain": round(float(np.median(gains))) if gains else 0,
                        "worst_gain": round(min(gains)) if gains else 0, "best_gain": round(max(gains)) if gains else 0,
                        "rows": [{"start": r["start"], "stockshock": r["stockshock"]["expected_profit"], "today": r["today"]["expected_profit"],
                                  "gain": r["profit_gain"]} for r in wins]},
            "baselines": {"today": "last year's average for the same month (what most teams buy today)",
                          "smart": "buy the forecast's likely demand (P50): the same forecast, no optimiser"},
            "honest": "Booking history is simulated (TBO's is not public). Each window is planned with only the data available "
                      "before it and scored on what sold; every plan gets the same rupee budget."}


PROOF_CITIES = ("goa", "dubai", "bali", "london")


def proof_cities(runner_for=None) -> dict:
    """The same season replay for each featured city, so one good city is never sold as the whole story."""
    rows = []
    for did in PROOF_CITIES:
        d = resolve(did, None)
        p = season_proof(d, runner=runner_for(d) if runner_for else None)
        t, w = p["season_total"], p["windows"]
        rows.append({"id": did, "name": d["name"], "today_spend": t["today_spend"], **{k: t[k] for k in ("stockshock_profit", "today_profit", "smart_profit",
                     "profit_uplift_pct", "profit_uplift_vs_smart_pct", "spend_change_pct", "unsold_cost_change_pct")},
                     "won": w["won"], "tied": w["tied"], "lost": w["lost"], "n": w["n"], "won_vs_smart": p["vs_smart"]["won"]})
    ss, td, sm = (sum(r[k] for r in rows) for k in ("stockshock_profit", "today_profit", "smart_profit"))
    return {"season": SEASON, "cities": rows,
            "total": {"stockshock_profit": ss, "today_profit": td, "smart_profit": sm,
                      "profit_uplift_pct": round((ss - td) / abs(td) * 100, 1) if td else None,
                      "profit_uplift_vs_smart_pct": round((ss - sm) / abs(sm) * 100, 1) if sm else None,
                      "won": sum(r["won"] for r in rows), "tied": sum(r["tied"] for r in rows), "lost": sum(r["lost"] for r in rows),
                      "n": sum(r["n"] for r in rows), "won_vs_smart": sum(r["won_vs_smart"] for r in rows),
                      # the business line: extra profit for every ₹1 crore a company pre-buys today
                      "extra_profit_per_cr_spend": round((ss - td) / max(sum(r["today_spend"] for r in rows), 1) * 1e7)},
            "honest": "Simulated booking history; every window planned with only the data of its time; same budget for every plan."}


def frontier(dest: dict, start: str | None = None, weeks: int = 8, budget_pct: float = 100, kinds: list | None = None,
             budget_inr: float | None = None) -> dict:
    start_ts = _start(start)
    _, items, scen, today_items, scen_base = _get_window(dest, start_ts, int(min(max(weeks, 2), 12)), kinds)
    W = (items, scen, today_items, scen_base)
    today = evaluate(today_items, items["q_today"].to_numpy(), scen_base)
    budget = float(budget_inr) if budget_inr else today["spend"] * float(budget_pct) / 100
    pts, marks = [], {}
    for rk in RISK:
        r = _optimise(W, float(budget_pct), rk, budget_inr)[0]
        if "exp_profit" in r:
            marks[rk] = {"worst5_loss": round(r["cvar95_loss"]), "expected_profit": round(r["exp_profit"])}
            pts.append(dict(marks[rk]))
    for w in (0.5, 2.5, 6.0):
        r = solve(items, scen, budget=budget, risk_cap=None, risk_weight=w, relax=True, time_limit=6)
        if "exp_profit" in r:
            pts.append({"worst5_loss": round(r["cvar95_loss"]), "expected_profit": round(r["exp_profit"])})
    pts.sort(key=lambda p: p["worst5_loss"])
    pareto, best = [], -1e18
    for p in pts:
        if p["expected_profit"] > best:
            pareto.append(p); best = p["expected_profit"]
    return {"points": pareto, "risk_points": marks, "today": {"worst5_loss": round(today["cvar95_loss"]), "expected_profit": round(today["exp_profit"])}}


PF_SCEN = 40


def warm(dests: list[dict] | None = None, weeks: int = 8) -> dict:
    """Pre-compute forecasts so the first Portfolio / Radar / planner click is instant."""
    t0 = time.time()
    from .world import world
    world()
    dests = dests if dests is not None else [resolve(i, None) for i in ("goa", "dubai", "bali", "london")]   # Portfolio defaults
    st = _start(None)
    n = 0
    for d in dests[:8]:
        try:
            _get_window(d, st, weeks); n += 1
        except ValueError:
            pass
    return {"warmed": n, "seconds": round(time.time() - t0, 2)}


# ------------------------------------------------------------------ portfolio: one budget, many destinations
def portfolio(dests: list[dict], budget_inr: float, start: str | None = None, weeks: int = 8, risk: str = "balanced",
              kinds: list | None = None) -> dict:
    """Split one maximum budget (in rupees) across several destinations, products and weeks at once."""
    t0 = time.time()
    if not dests:
        raise ValueError("add at least one destination")
    dests = dests[:8]
    weeks = int(min(max(weeks, 2), 12))
    start_ts = _start(start)
    parts = []
    for d in dests:
        try:
            _, it, sc, td, sb = _get_window(d, start_ts, weeks, kinds)
        except ValueError:
            continue
        it = it.assign(dest_id=d["id"], dest_name=d["name"], cc=d.get("cc", ""), airport=d.get("airport", ""))
        parts.append((it, sc, td, sb))
    if not parts:
        raise ValueError("none of these destinations has the selected products")
    items = pd.concat([p[0] for p in parts], ignore_index=True)
    today_items = pd.concat([p[2] for p in parts], ignore_index=True)
    # 40 of the 60 scenarios per line: the joint solve over many cities stays under ~1 s
    scen, scen_base = np.vstack([p[1][:, :PF_SCEN] for p in parts]), np.vstack([p[3][:, :PF_SCEN] for p in parts])
    # today's rule, held to the same budget: each line scaled down evenly if it would overspend
    q_today = _today_q(items, budget_inr)
    items["q_today"] = q_today
    W = (items, scen, today_items, scen_base)
    order = [risk] + [rk for rk in RISK if rk != risk]
    with ThreadPoolExecutor(len(order)) as ex:     # HiGHS releases the GIL, so the three risk levels solve side by side
        outs = list(ex.map(lambda rk: _optimise(W, 100, rk, budget_inr, q_today), order))
    res, today, budget = outs[0]
    items, scen = _settle(W, res)
    items = _annotate(items, res["q"])
    items["spend"] = items["q"] * items["unit_cost"]
    compare = {rk: {**_kpis(o[0]), "units": int(np.sum(o[0]["q"]))} for rk, o in zip(order, outs)}
    compare = {rk: compare[rk] for rk in RISK}
    by_dest = (items.groupby(["dest_id", "dest_name", "cc"], sort=False)
               .agg(spend=("spend", "sum"), units=("q", "sum")).reset_index())
    by_kind = items.groupby("kind")["spend"].sum()
    by_week = items.groupby(["week", "dest_name"])["spend"].sum().unstack(fill_value=0)
    lines = []
    for r in items[items["q"] > 0].sort_values("spend", ascending=False).itertuples():
        lines.append({"dest_id": r.dest_id, "dest": r.dest_name, "cc": r.cc, "airport": r.airport, "product": r.product,
                      "kind": r.kind, "segment": r.segment, "week": r.week.strftime("%Y-%m-%d"), "q": int(r.q),
                      "q_today": int(r.q_today), "unit_cost": int(r.unit_cost), "sell_price": int(r.sell_price),
                      "price_change_pct": round((r.price_mult - 1) * 100), "spend": int(r.spend), "action": r.action,
                      "reason": r.reason, "drivers": r.drivers, "p50": round(r.p50)})
    return {"budget": round(budget), "start": start_ts.strftime("%Y-%m-%d"), "weeks": weeks, "risk": risk,
            "kpis": {"stockshock": _kpis(res), "today": _kpis(today)}, "risk_compare": compare,
            "by_dest": [{"id": r.dest_id, "name": r.dest_name, "cc": r.cc, "spend": int(r.spend), "units": int(r.units)} for r in by_dest.itertuples()],
            "by_kind": {k: int(v) for k, v in by_kind.items()},
            "by_week": {"weeks": [w.strftime("%Y-%m-%d") for w in by_week.index], "series": {c: [int(v) for v in by_week[c]] for c in by_week.columns}},
            "lines": lines, "stress": _stress(items, res["q"], today_items, q_today, scen, scen_base),
            "scenarios": PF_SCEN, "seconds": round(time.time() - t0, 2)}


# ------------------------------------------------------------------ opportunity radar
_RADAR_FULL: dict = {}


def radar(dests: list[dict], start: str | None = None, weeks: int = 8, kinds: list | None = None, limit: int = 25) -> dict:
    """Rank destination x product x week by how attractive a pre-buy looks, from history alone (fast):
    last year's demand in the window, search momentum, look-to-book, sold-outs, buy price and margin.
    The full ranking is computed once per (places, week, kinds) and sliced for each `limit`: the Radar tab (top 25)
    and the world atlas (every row) used to rank the same 118 places twice. Scores are scaled to the full set's
    best row either way, so a slice is identical to computing it with that limit."""
    key = (tuple(d["id"] for d in dests), str(_start(start).date()), int(weeks), tuple(kinds or ()))
    full = _RADAR_FULL.get(key)
    if full is None:
        full = _radar_full(dests, start, weeks, kinds)
        _RADAR_FULL[key] = full
        if len(_RADAR_FULL) > 16:
            _RADAR_FULL.pop(next(iter(_RADAR_FULL)))
    if not full["rows"]:
        return {"rows": [], "alerts": []}
    rows = full["rows"][:limit]
    alerts = []
    for r in rows[:6]:
        u = {"hotel": "nights", "flight": "seats", "activity": "passes", "transfer": "seats"}[r["kind"]]
        lead = "Buy early" if r["price_idx"] < 1.03 else "Lock part now"
        alerts.append({"dest_id": r["dest_id"], "kind": r["kind"], "level": "hot" if r["score"] >= 70 else "watch",
                       "text": f"{lead}: {r['product']} in {r['dest']} — ~{r['demand']:,} {u} expected, "
                               f"{', '.join(r['why'][:2]) or 'steady demand'}; margin {r['margin_pct']:.0f}%."})
    return {"rows": list(rows), "alerts": alerts, "start": full["start"], "weeks": full["weeks"], "scanned": full["scanned"],
            "seconds": full["seconds"]}


def _radar_full(dests: list[dict], start: str | None, weeks: int, kinds: list | None) -> dict:
    t0 = time.time()
    start_ts = _start(start)
    end = start_ts + pd.Timedelta(weeks=int(weeks))
    yr = pd.Timedelta(weeks=52)
    rows = []
    for d in dests:
        df = _history(d, start_ts)
        prods = {p["name"]: p for p in cat.products_for(d)}
        wk = df["week"]
        recent = df[wk >= start_ts - pd.Timedelta(weeks=6)]
        recent_ly = df[(wk >= start_ts - yr - pd.Timedelta(weeks=6)) & (wk < start_ts - yr)]
        ly = df[(wk >= start_ts - yr) & (wk < end - yr)]
        # one grouped sum per window instead of four boolean filters per product (same numbers, ~10x less pandas work)
        cols = ["searches_6w_ahead", "bookings_gross"]
        now_s = recent.groupby("product", sort=False)[cols].sum()
        ly_s = recent_ly.groupby("product", sort=False)[cols].sum()
        for name, g in ly.groupby("product", sort=False):
            p = prods.get(name)
            if p is None or (kinds and p["kind"] not in kinds):
                continue
            s_now, b_now = (now_s.loc[name].tolist() if name in now_s.index else (0, 0))
            s_ly, b_ly = (ly_s.loc[name].tolist() if name in ly_s.index else (0, 0))
            momentum = (s_now / max(s_ly, 1) - 1) * 100
            ltb_ch = ((s_now / max(b_now, 1)) / max(s_ly / max(b_ly, 1), 1e-6) - 1) * 100
            best = g.loc[g["demand"].idxmax()]
            pidx = float(price_index(p["kind"], g["season_factor"]).mean())
            margin = (p["sell_price"] - p["unit_cost"] * pidx) / (p["unit_cost"] * pidx)
            demand = float(g["demand"].sum()) * (1 + np.clip(momentum, -40, 60) / 100)
            sold = int(g["sold_out"].sum())
            value = demand * p["unit_cost"] * pidx
            score = margin * value * (1 + 0.25 * sold) * (1 + np.clip(momentum, -40, 60) / 200) / pidx
            why = []
            if momentum >= 10: why.append(f"searches {momentum:+.0f}%")
            if sold: why.append(f"sold out {sold} wk last year")
            if pidx <= 0.96: why.append("cheap buy price")
            if pidx >= 1.08: why.append("peak buy price")
            if ltb_ch <= -10: why.append("lookers converting faster")
            rows.append({"dest_id": d["id"], "dest": d["name"], "country": d.get("country", ""), "cc": d.get("cc", ""),
                         "type": cat.SEASONS[d["type"]]["label"], "product": name, "kind": p["kind"], "segment": p["segment"],
                         "best_week": (best["week"] + yr).strftime("%Y-%m-%d"), "demand": round(demand),
                         "search_momentum": round(momentum), "ltb_change": round(ltb_ch), "sold_out_weeks": sold,
                         "price_idx": round(pidx, 3), "margin_pct": round(margin * 100, 1),
                         "est_return_pct": round(margin * 100 * (1 - 0.12 / (1 + sold)), 1), "value": round(value),
                         "_score": score, "why": why})
    if not rows:
        return {"rows": [], "start": start_ts.strftime("%Y-%m-%d"), "weeks": int(weeks), "scanned": len(dests), "seconds": 0}
    mx = max(r["_score"] for r in rows) or 1
    for r in rows:
        r["score"] = round(100 * max(r.pop("_score"), 0) / mx)
    rows.sort(key=lambda r: -r["score"])
    return {"rows": rows, "start": start_ts.strftime("%Y-%m-%d"), "weeks": int(weeks), "scanned": len(dests),
            "seconds": round(time.time() - t0, 2)}
