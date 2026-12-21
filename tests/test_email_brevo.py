"""Email over Brevo's HTTPS API (Render's free plan blocks SMTP ports): the request shape, and that SMTP is not touched."""
import json
import os
import unittest
from unittest import mock

from tests import _env  # noqa: F401  (throwaway database, no real keys) — must come before the engine import
from stockshock import notify  # noqa: E402


class _Resp:
    status = 201
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def read(self): return b'{"messageId":"x"}'


class BrevoEmail(unittest.TestCase):
    def setUp(self):
        self.env = mock.patch.dict(os.environ, {"BREVO_API_KEY": "test-key", "EMAIL_FROM": "STOCKSHOCK <team@example.com>"}, clear=False)
        self.env.start()
        for k in ("SMTP_HOST", "SMTP_FROM"):
            os.environ.pop(k, None)

    def tearDown(self):
        self.env.stop()

    def test_channel_on_without_smtp(self):
        self.assertTrue(notify.channels()["email"])
        self.assertEqual(notify.email_via(), "brevo")

    def test_brevo_request(self):
        sent = {}
        def fake(req, timeout=0):
            sent["url"], sent["key"], sent["body"] = req.full_url, req.get_header("Api-key"), json.loads(req.data)
            return _Resp()
        with mock.patch("urllib.request.urlopen", fake), mock.patch("smtplib.SMTP") as smtp:
            notify._brevo(os.environ["EMAIL_FROM"], "judge@example.com", "STOCKSHOCK · code", "Your code is 123456")
            smtp.assert_not_called()
        self.assertEqual(sent["url"], "https://api.brevo.com/v3/smtp/email")
        self.assertEqual(sent["key"], "test-key")
        self.assertEqual(sent["body"]["sender"], {"name": "STOCKSHOCK", "email": "team@example.com"})
        self.assertEqual(sent["body"]["to"], [{"email": "judge@example.com"}])
        self.assertIn("123456", sent["body"]["textContent"])


if __name__ == "__main__":
    unittest.main()
