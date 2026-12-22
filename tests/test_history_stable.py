"""The simulated past must not change when 'today' moves: the same week has the same demand whatever the cut-off."""
import unittest

from tests import _env  # noqa: F401  (isolated database / env)

import pandas as pd

from stockshock import catalog as cat
from stockshock.data import history
from stockshock import service


class HistoryStable(unittest.TestCase):
    def test_same_week_same_numbers_whatever_today_is(self):
        d = service.resolve("goa", None)
        prods = cat.products_for(d)
        a = history(d, prods, cat.seed_for("goa"), pd.Timestamp("2026-01-26"))
        b = history(d, prods, cat.seed_for("goa"), pd.Timestamp("2027-06-28"))
        common = b[b["week"] <= a["week"].max()].reset_index(drop=True)
        self.assertEqual(len(common), len(a))
        pd.testing.assert_series_equal(a["demand"], common["demand"], check_names=False)

    def test_replay_is_repeatable(self):
        d = service.resolve("goa", None)
        r1 = service.replay_check(d, start="2026-12-28")
        service._window_cached.cache_clear(); service._history_cached.cache_clear()
        r2 = service.replay_check(d, start="2026-12-28")
        self.assertEqual(r1["stockshock"]["expected_profit"], r2["stockshock"]["expected_profit"])
        self.assertEqual(r1["today"]["expected_profit"], r2["today"]["expected_profit"])


if __name__ == "__main__":
    unittest.main()
