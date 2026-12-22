"""The proof figures the landing shows first (frontend/data/proof-goa.json) must be exactly what the engine computes."""
import json
import os
import unittest

from tests import _env  # noqa: F401

from stockshock import service

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class ProofSnapshot(unittest.TestCase):
    def test_committed_proofs_match_the_engine(self):
        for fname, kinds in (("proof-goa.json", None), ("proof-goa-hotel.json", ["hotel"])):
            with self.subTest(file=fname):
                with open(os.path.join(ROOT, "frontend", "data", fname), encoding="utf-8") as f:
                    saved = json.load(f)
                live = service.season_proof(service.resolve("goa", None), kinds=kinds)
                self.assertEqual(saved["season_total"], live["season_total"], "run python others/build_proof.py")
                self.assertEqual(saved["windows"], live["windows"], "run python others/build_proof.py")

    def test_committed_city_table_matches_the_engine(self):
        with open(os.path.join(ROOT, "frontend", "data", "proof-cities.json"), encoding="utf-8") as f:
            saved = json.load(f)
        live = service.proof_cities()
        self.assertEqual(saved["cities"], live["cities"], "run python others/build_proof.py")
        self.assertEqual(saved["total"], live["total"], "run python others/build_proof.py")

    def test_never_ships_worse_on_its_own_forecast_but_replay_is_honest(self):
        live = service.season_proof(service.resolve("goa", None))
        w = live["windows"]
        self.assertEqual(w["won"] + w["tied"] + w["lost"], w["n"])
        self.assertGreater(live["season_total"]["profit_uplift_pct"], 0)


if __name__ == "__main__":
    unittest.main()
