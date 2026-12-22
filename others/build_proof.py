"""Write the engine's 2025-26 season replay for Goa to frontend/data/proof-goa.json.

The landing page and the ad show this file at once (a cold free server can take a minute to answer), then ask the live
engine (/api/proof) and switch to its answer. tests/test_proof_snapshot.py fails if the file and the engine disagree,
so the file is always the engine's own output, never a typed-in number. Run it after any change to the engine."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))
os.environ.setdefault("STOCKSHOCK_CACHE", os.path.join(ROOT, "backend", "var", "cache-build"))

from stockshock import service  # noqa: E402


# (dest, kinds): the landing's figure (Goa, everything) and the Stress lab's first screen (Goa hotels)
SAVED = (("goa", None), ("goa", ["hotel"]))


def name(dest: str, kinds) -> str:
    return f"proof-{dest}" + (f"-{'-'.join(kinds)}" if kinds else "") + ".json"


def build(dest: str = "goa", kinds=None) -> dict:
    return service.season_proof(service.resolve(dest, None), kinds=kinds)


if __name__ == "__main__":
    out = service.proof_cities()
    path = os.path.join(ROOT, "frontend", "data", "proof-cities.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    t = out["total"]
    print(f"wrote {path}: {t['profit_uplift_pct']:+}% vs today's rule, {t['profit_uplift_vs_smart_pct']:+}% vs forecast-only, won {t['won']} of {t['n']}")
    for dest, kinds in SAVED:
        out = build(dest, kinds)
        path = os.path.join(ROOT, "frontend", "data", name(dest, kinds))
        with open(path, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        t, w = out["season_total"], out["windows"]
        print(f"wrote {path}: {t['profit_uplift_pct']:+}% profit, won {w['won']} of {w['n']} windows")
