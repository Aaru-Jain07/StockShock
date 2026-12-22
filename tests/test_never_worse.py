"""The safety net: a plan never earns less, and never serves a smaller share of demand, than today's rule."""
import unittest

from tests import _env  # noqa: F401

from stockshock import service


class NeverWorse(unittest.TestCase):
    def test_profit_and_service_never_below_todays_rule(self):
        for did in ("goa", "dubai", "london"):
            d = service.resolve(did, None)
            for kinds in (None, ["hotel"], ["activity"]):
                r = service.plan(d, start="2026-12-28", kinds=kinds)
                ss, td = r["kpis"]["stockshock"], r["kpis"]["today"]
                with self.subTest(dest=did, kinds=kinds):
                    self.assertGreaterEqual(ss["expected_profit"], td["expected_profit"])
                    self.assertGreaterEqual(ss["served_pct"] + 0.05, td["served_pct"])


if __name__ == "__main__":
    unittest.main()
