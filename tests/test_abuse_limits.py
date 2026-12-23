"""The site must not be usable as a spam relay or an SMS-pumping target, and the ledger must not take anonymous writes."""
import unittest

from tests import _env  # noqa: F401

from stockshock import api_core, auth, guard


def call(route, **p):
    return api_core.handle(route, p)


class AbuseLimits(unittest.TestCase):
    def setUp(self):
        guard.reset()

    def demo_token(self, ip="1.1.1.1"):
        code, out = call("auth/demo", _ip=ip)
        self.assertEqual(code, 200, out)
        return out["token"]

    def test_alerts_need_a_session(self):
        code, out = call("notify", event="test", text="hi", to={"sms": "+919999999999", "email": "victim@example.com"})
        self.assertEqual(code, 401)

    def test_alerts_only_reach_verified_contacts(self):
        tok = self.demo_token()
        code, out = call("notify", _auth=tok, event="test", text="hi", to={"sms": "+919999999999", "email": "victim@example.com"})
        self.assertEqual(code, 200, out)
        self.assertEqual(out["sent_to"], [])           # the demo account has no verified contact
        self.assertIn("note", out)
        # a password account never verified its email either
        s = auth.signup("someone.else@example.com", "longpassword1", "X")
        code, out = call("notify", _auth=s["token"], event="test", text="hi", to={"email": "victim@example.com"})
        self.assertEqual(out["sent_to"], [])

    def test_google_account_alerts_go_to_its_own_email_only(self):
        self.assertEqual(guard.verified_contacts({"provider": "google", "email": "me@gmail.com"}), {"email": "me@gmail.com"})
        self.assertEqual(guard.verified_contacts({"provider": "phone", "phone": "+919000000000", "email": "x"}),
                         {"sms": "+919000000000", "whatsapp": "+919000000000"})
        self.assertEqual(guard.verified_contacts({"provider": "password", "email": "a@b.c"}), {})

    def test_alert_rate_limit_per_account(self):
        tok = self.demo_token()
        codes = [call("notify", _auth=tok, event="t", text="x")[0] for _ in range(4)]
        self.assertEqual(codes[:3], [200, 200, 200])
        self.assertEqual(codes[3], 429)

    def test_ledger_writes_need_a_session(self):
        code, _ = call("ledger/hold", idem="anon-1", ref="ANON-1", amount_inr=100, kind="hotel", where="goa")
        self.assertEqual(code, 401)
        tok = self.demo_token()
        code, out = call("ledger/hold", _auth=tok, idem="ok-1", ref="OK-1", amount_inr=100, kind="hotel", where="goa")
        self.assertEqual(code, 200, out)
        code, _ = call("ledger/hold", _auth=tok, idem="big-1", ref="BIG-1", amount_inr=5e9, kind="hotel", where="goa")
        self.assertEqual(code, 400)

    def test_phone_codes_india_only_and_capped_per_address(self):
        code, out = call("auth/phone/start", phone="+447700900123", _ip="2.2.2.2")
        self.assertEqual(code, 400)
        codes = [call("auth/phone/start", phone=f"+9190000000{i:02d}", _ip="3.3.3.3")[0] for i in range(7)]
        self.assertEqual(codes[6], 429, codes)

    def test_demo_sessions_capped_per_address(self):
        codes = [call("auth/demo", _ip="4.4.4.4")[0] for _ in range(41)]
        self.assertEqual(codes[-1], 429)


class ServerStripsSpoofedFields(unittest.TestCase):
    def test_client_cannot_set_auth_or_ip(self):
        try:
            from fastapi.testclient import TestClient
        except Exception:  # noqa: BLE001
            self.skipTest("fastapi not installed")
        import importlib, sys, os
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "backend"))
        main = importlib.import_module("main")
        guard.reset()
        c = TestClient(main.app)
        tok = c.post("/api/auth/demo", json={}).json()["token"]
        r = c.post("/api/notify", json={"event": "t", "text": "x", "_auth": tok})      # token smuggled in the body
        self.assertEqual(r.status_code, 401)
        r = c.post("/api/notify", json={"event": "t", "text": "x"}, headers={"Authorization": "Bearer " + tok})
        self.assertEqual(r.status_code, 200)


if __name__ == "__main__":
    unittest.main()
