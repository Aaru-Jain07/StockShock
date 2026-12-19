"""Engine tests: search, plans, radar, ledger and sign-in, run through the same handler the website calls.

    python -m unittest discover -s tests -v

Uses only the standard library plus the engine's own requirements (numpy, pandas, scipy, scikit-learn).
FastAPI is not needed: api_core.handle() is the code behind every /api route.
"""
import sqlite3
import unittest
import uuid

from tests import _env  # noqa: F401  (sets a throwaway database before the engine is imported)
from stockshock import auth, ledger
from stockshock.api_core import handle


def ok(route, params=None):
    code, out = handle(route, params or {})
    if code != 200:
        raise AssertionError(f"/api/{route} returned {code}: {out}")
    return out


class Routes(unittest.TestCase):
    def test_health(self):
        self.assertEqual(ok("health"), {"ok": True})

    def test_unknown_route_is_404(self):
        code, out = handle("no-such-route", {})
        self.assertEqual(code, 404)
        self.assertIn("error", out)

    def test_unknown_destination_is_400(self):
        code, out = handle("plan", {"dest": "zz-not-a-place"})
        self.assertEqual(code, 400)
        self.assertIn("unknown destination", out["error"])

    def test_catalog_has_featured_places(self):
        cat = ok("catalog")
        self.assertGreaterEqual(len(cat["destinations"]), 100)
        self.assertTrue(all({"id", "name", "country"} <= set(d) for d in cat["destinations"]))


class Search(unittest.TestCase):
    def test_exact_city_comes_first(self):
        res = ok("search", {"q": "pari", "limit": 8})["results"]
        self.assertEqual(res[0]["name"], "Paris")
        self.assertTrue(res[0]["featured"])
        self.assertLessEqual(len(res), 8)

    def test_london_first_for_lond(self):
        self.assertEqual(ok("search", {"q": "Lond", "limit": 5})["results"][0]["name"], "London")

    def test_accents_do_not_matter(self):
        names = [r["name"] for r in ok("search", {"q": "sao paulo", "limit": 10})["results"]]
        self.assertIn("São Paulo", names)

    def test_no_duplicate_featured_rows(self):
        res = ok("search", {"q": "goa", "limit": 12})["results"]
        keys = [(r["name"].lower(), r["country"]) for r in res]
        self.assertEqual(len(keys), len(set(keys)))

    def test_every_result_has_an_airport(self):
        for r in ok("search", {"q": "tok", "limit": 10})["results"]:
            self.assertTrue(r.get("airport"), r)


class Plans(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = ok("plan", {"dest": "goa"})

    def test_plan_shape(self):
        p = self.plan
        for k in ("destination", "kpis", "products", "risk_compare", "stress"):
            self.assertIn(k, p)
        self.assertEqual(p["weeks"], 8)
        self.assertGreater(len(p["products"]), 0)

    def test_balanced_never_worse_than_todays_rule_in_a_bad_week(self):
        k = self.plan["kpis"]
        self.assertLessEqual(k["stockshock"]["worst5_loss"], k["today"]["worst5_loss"])

    def test_plan_stays_inside_the_budget(self):
        k = self.plan["kpis"]["stockshock"]
        self.assertLessEqual(k["spend"], self.plan["budget"] + 1)

    def test_served_share_is_a_percentage(self):
        for side in ("stockshock", "today"):
            self.assertTrue(0 <= self.plan["kpis"][side]["served_pct"] <= 100)

    def test_same_question_same_answer(self):
        again = ok("plan", {"dest": "goa"})
        self.assertEqual(again["kpis"], self.plan["kpis"])

    def test_every_risk_level_answers(self):
        for risk in ("careful", "balanced", "bold"):
            self.assertIn("kpis", ok("plan", {"dest": "goa", "risk": risk}))


class Radar(unittest.TestCase):
    def test_radar_is_ranked(self):
        rows = ok("radar", {"limit": 10})["rows"]
        self.assertGreater(len(rows), 0)
        scores = [r["score"] for r in rows]
        self.assertEqual(scores, sorted(scores, reverse=True))


class Ledger(unittest.TestCase):
    def test_hold_commit_refund_balances_to_zero(self):
        ref, idem = "T-" + uuid.uuid4().hex[:8], "i-" + uuid.uuid4().hex[:8]
        h = ledger.hold(idem, ref, 12345.67, "hotel", "goa")
        self.assertEqual(h["status"], "inflight")
        self.assertEqual(h["amount"], 1234567)                      # integer paise
        self.assertTrue(ledger.hold(idem, ref, 12345.67, "hotel", "goa")["replayed"])   # idempotent
        self.assertEqual(ledger.commit(ref)["status"], "applied")
        self.assertTrue(ledger.commit(ref)["replayed"])
        refund = ledger.cancel(ref)
        self.assertEqual(refund["kind"], "refund")
        v = ledger.verify()
        self.assertTrue(v["ok"], v)
        self.assertEqual(v["sum_paise"], 0)

    def test_void_an_inflight_hold(self):
        ref = "T-" + uuid.uuid4().hex[:8]
        ledger.hold("i-" + uuid.uuid4().hex[:8], ref, 500, "flight", "dubai")
        self.assertEqual(ledger.cancel(ref)["status"], "void")
        self.assertTrue(ledger.verify()["ok"])

    def test_tampering_is_detected(self):
        ref = "T-" + uuid.uuid4().hex[:8]
        ledger.hold("i-" + uuid.uuid4().hex[:8], ref, 999, "activity", "bali")
        self.assertTrue(ledger.verify()["ok"])
        db = sqlite3.connect(_env.os.environ["STOCKSHOCK_DB"])
        try:
            seq = db.execute("SELECT MAX(seq) FROM entries").fetchone()[0]
            try:
                db.execute("UPDATE entries SET amount = amount + 1 WHERE seq = ?", (seq,))
                db.commit()
            except sqlite3.DatabaseError:
                return                                              # a trigger refused the edit: also a pass
            self.assertFalse(ledger.verify()["ok"])
            db.execute("UPDATE entries SET amount = amount - 1 WHERE seq = ?", (seq,))
            db.commit()
        finally:
            db.close()

    def test_commit_without_hold_fails(self):
        with self.assertRaises(ValueError):
            ledger.commit("never-held-" + uuid.uuid4().hex[:6])


class SignIn(unittest.TestCase):
    def setUp(self):
        self._send = auth._send
        auth._send = lambda *a, **k: False                          # never send a real email or SMS from a test

    def tearDown(self):
        auth._send = self._send

    def test_signup_login_me_logout(self):
        email = f"t{uuid.uuid4().hex[:8]}@example.com"
        s = auth.signup(email, "secret123", "Tester")
        self.assertTrue(s["new"])
        self.assertEqual(auth.me(s["token"])["user"]["email"], email)
        self.assertTrue(auth.login(email.upper(), "secret123")["token"])   # email is case-insensitive
        auth.logout(s["token"])
        with self.assertRaises(ValueError):
            auth.me(s["token"])

    def test_wrong_password_and_duplicates_are_refused(self):
        email = f"t{uuid.uuid4().hex[:8]}@example.com"
        auth.signup(email, "secret123")
        with self.assertRaises(ValueError):
            auth.login(email, "wrong-pass")
        with self.assertRaises(ValueError):
            auth.signup(email, "another1")

    def test_input_checks(self):
        with self.assertRaises(ValueError):
            auth.signup("not-an-email", "secret123")
        with self.assertRaises(ValueError):
            auth.signup(f"t{uuid.uuid4().hex[:8]}@example.com", "12345")

    def test_forgot_password_code_is_single_use(self):
        email = f"t{uuid.uuid4().hex[:8]}@example.com"
        auth.signup(email, "secret123")
        out = auth.forgot(email)
        code = out["demo_code"]
        self.assertRegex(code, r"^\d{6}$")
        self.assertTrue(auth.reset(email, code, "newpass99")["token"])
        with self.assertRaises(ValueError):
            auth.reset(email, code, "again999")
        self.assertTrue(auth.login(email, "newpass99")["token"])

    def test_forgot_gives_the_same_answer_for_unknown_emails(self):
        out = auth.forgot(f"nobody{uuid.uuid4().hex[:6]}@example.com")
        self.assertTrue(out["ok"])
        self.assertNotIn("demo_code", out)


if __name__ == "__main__":
    unittest.main()
