"""v9 analytics on top of the planner: what-if stress lab and a quant-style back-test scorecard.

Every number here is computed from the same windows, scenarios and optimiser the plan uses, so the
Lab, the plan and the assistant can never disagree (one source of truth, see METRICS)."""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

from . import service as S
from .optimize import _avail

ELASTICITY = 1.4          # demand falls ~1.4% for every 1% the sell price rises (stated assumption, shown in the UI)

METRICS = {               # versioned metric registry: the definitions every screen and the assistant read
    "version": "2026.11-v9",
    "exp_profit": "Mean profit over all demand scenarios (sell revenue + late live buys − pre-buy cost + salvage).",
    "p5": "5th-percentile profit across scenarios: a bad-but-plausible week.",
    "prob_loss": "Share of scenarios where the plan loses money.",
    "var95": "Value at risk: the loss exceeded in only 5% of scenarios.",
    "cvar95": "Expected loss in the worst 5% of scenarios (what the optimiser caps).",
    "served_pct": "Share of demand served from pre-bought or live stock.",
    "win_rate": "Share of replayed weeks where STOCKSHOCK beat today's rule on what actually sold.",
    "max_drawdown": "Largest fall of cumulative replay profit from its running peak.",
    "profit_factor": "Sum of weekly gains over today's rule divided by sum of weekly shortfalls.",
    "sharpe": "Mean weekly excess profit over today's rule ÷ its std, annualised by √52.",
    "band_coverage": "Share of product-weeks whose actual demand (at our prices) landed inside the P10–P90 band of the plan's scenarios (target 80%).",
}


def _profit_matrix(items: pd.DataFrame, q, demand: np.ndarray, price_mult: float = 1.0) -> np.ndarray:
    """Per-line, per-scenario profit (n_items x n_scen); same accounting as optimize.evaluate."""
    c = items["unit_cost"].to_numpy(float)[:, None]
    p = items["sell_price"].to_numpy(float)[:, None] * price_mult
    l = items["live_buy_cost"].to_numpy(float)[:, None]
    sv = items["salvage_share"].to_numpy(float)[:, None] * c
    a = _avail(items, demand)
    q = np.asarray(q, float)[:, None]
    x = np.minimum(q, demand)
    y = np.floor(a * (demand - x))
    return p * x + (p - l) * y - c * q + sv * (q - x)


def _risk(items, q, demand, price_mult=1.0) -> dict:
    pm = _profit_matrix(items, q, demand, price_mult)
    prof = pm.sum(axis=0)
    loss = -prof
    k = max(1, int(math.ceil(0.05 * loss.size)))
    served = np.minimum(np.asarray(q, float)[:, None], demand)
    served = served + np.floor(_avail(items, demand) * (demand - served))
    return {"exp_profit": round(float(prof.mean())), "p5": round(float(np.percentile(prof, 5))),
            "p50": round(float(np.percentile(prof, 50))), "p95": round(float(np.percentile(prof, 95))),
            "prob_loss": round(float((prof < 0).mean()) * 100, 1),
            "var95": round(float(np.percentile(loss, 95))), "cvar95": round(float(np.sort(loss)[-k:].mean())),
            "served_pct": round(100 * float(served.sum()) / max(float(demand.sum()), 1), 1),
            "spend": round(float((items["unit_cost"].to_numpy(float) * np.asarray(q, float)).sum())),
            "_dist": prof}


def whatif(dest: dict, start=None, weeks=8, budget_pct=100, risk="balanced", kinds=None, budget_inr=None,
           shock_pct=0.0, price_pct=0.0) -> dict:
    shock = float(min(max(shock_pct, -60), 80)) / 100
    price = float(min(max(price_pct, -25), 25)) / 100
    start_ts = S._start(start)
    _, items, scen, today_items, scen_base = S._get_window(dest, start_ts, int(weeks), kinds)
    res, _, _ = S._optimise((items, scen, today_items, scen_base), float(budget_pct), risk, budget_inr)
    items, scen = S._settle((items, scen, today_items, scen_base), res)
    q_today = S._today_q(items, budget_inr)
    dm = (1 + shock) * (1 + price) ** (-ELASTICITY)          # demand after the shock and our own price move
    a = _risk(items, res["q"], np.round(scen * dm), 1 + price)
    b = _risk(today_items, q_today, np.round(scen_base * dm), 1 + price)
    lo, hi = float(min(a["_dist"].min(), b["_dist"].min())), float(max(a["_dist"].max(), b["_dist"].max()))
    edges = np.linspace(lo, hi if hi > lo else lo + 1, 21)
    hist = {"edges": [round(float(e)) for e in edges],
            "stockshock": np.histogram(a.pop("_dist"), edges)[0].tolist(), "today": np.histogram(b.pop("_dist"), edges)[0].tolist()}
    return {"destination": {"id": dest["id"], "name": dest["name"]}, "start": start_ts.strftime("%Y-%m-%d"), "weeks": int(weeks),
            "risk": risk, "shock_pct": round(shock * 100), "price_pct": round(price * 100), "demand_mult": round(dm, 3),
            "stockshock": a, "today": b, "hist": hist, "scenarios": int(scen.shape[1]),
            "assumptions": [f"price elasticity −{ELASTICITY}", "same pre-buy plan, re-scored on shifted scenarios",
                            "today's rule held to the same budget"], "metrics_version": METRICS["version"]}


def backtest(dest: dict, start=None, weeks=8, budget_pct=100, risk="balanced", kinds=None, budget_inr=None) -> dict:
    """Last year's same window, planned with data available then, scored week by week on what sold."""
    start_ts = S._start(start)
    _, items, scen, today_items, scen_base = S._get_window(dest, start_ts, int(weeks), kinds, year_back=True)
    res, _, _ = S._optimise((items, scen, today_items, scen_base), float(budget_pct), risk, budget_inr)
    items, scen = S._settle((items, scen, today_items, scen_base), res)
    base = items["demand"].to_numpy(float)[:, None]
    actual = np.round(base * items["demand_mult"].to_numpy()[:, None])
    pa = _profit_matrix(items, res["q"], actual)[:, 0]
    pb = _profit_matrix(today_items, S._today_q(items, budget_inr), base)[:, 0]
    wk = pd.to_datetime(items["week"]).dt.strftime("%Y-%m-%d").to_numpy()
    order = sorted(set(wk))
    ws = np.array([pa[wk == w].sum() for w in order]); wt = np.array([pb[wk == w].sum() for w in order])
    eq_s, eq_t = np.cumsum(ws), np.cumsum(wt)

    def mdd(eq):
        peak = np.maximum.accumulate(np.concatenate([[0.0], eq]))[1:]
        return float((peak - eq).max()) if len(eq) else 0.0
    ex = ws - wt
    sd = float(ex.std(ddof=1)) if len(ex) > 1 else 0.0
    down = ex[ex < 0]
    dsd = float(np.sqrt((down ** 2).mean())) if len(down) else 0.0
    gains, losses = float(ex[ex > 0].sum()), float(-ex[ex < 0].sum())
    # calibration: did what actually sold (at our prices) land inside the P10-P90 band of the scenarios the plan was optimised on?
    act, lo, hi = actual[:, 0], np.percentile(scen, 10, axis=1), np.percentile(scen, 90, axis=1)
    cover = float(((act >= lo - 0.5) & (act <= hi + 0.5)).mean())
    return {"destination": {"id": dest["id"], "name": dest["name"]}, "start": order[0] if order else None, "weeks": len(order),
            "risk": risk, "week_labels": order,
            "weekly": {"stockshock": [round(float(x)) for x in ws], "today": [round(float(x)) for x in wt]},
            "equity": {"stockshock": [round(float(x)) for x in eq_s], "today": [round(float(x)) for x in eq_t]},
            "metrics": {"total_stockshock": round(float(ws.sum())), "total_today": round(float(wt.sum())),
                        "excess": round(float(ex.sum())), "win_rate": round(100 * float((ex > 0).mean()), 1) if len(ex) else 0,
                        "max_drawdown": round(mdd(eq_s)), "max_drawdown_today": round(mdd(eq_t)),
                        "profit_factor": round(gains / losses, 2) if losses > 0 else None,
                        "sharpe": round(float(ex.mean()) / sd * math.sqrt(52), 2) if sd > 0 else None,
                        "sortino": round(float(ex.mean()) / dsd * math.sqrt(52), 2) if dsd > 0 else None,
                        "band_coverage": round(cover * 100, 1)},
            "honest": "Booking history is simulated (TBO's is not public). Plans use only data available before each week; "
                      "both plans get the same rupee budget.", "metrics_version": METRICS["version"]}
