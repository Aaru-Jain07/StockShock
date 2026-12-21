"""The Render entry point (FastAPI, app.py → backend/main.py) must expose every engine route the local dev server does.
Regression: /api/selftest worked locally but answered 404 on Render, so status.html showed "0 checks"."""
import unittest

from tests import _env  # noqa: F401  (throwaway database before the engine is imported)

try:
    from fastapi.testclient import TestClient
    import main  # backend/main.py (on sys.path via _env)
except Exception:  # noqa: BLE001 - FastAPI/httpx not installed: skip, the dev-server tests still run
    TestClient = None


@unittest.skipIf(TestClient is None, "fastapi / httpx not installed")
class FastApiRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = TestClient(main.app)

    def test_selftest_served(self):
        r = self.c.get("/api/selftest")
        self.assertEqual(r.status_code, 200, r.text[:200])
        self.assertTrue(r.json()["checks"])

    def test_status_routes(self):
        for path in ("/api/health", "/api/notify/status", "/api/auth/config", "/api/radar?limit=5", "/api/ledger/verify"):
            self.assertEqual(self.c.get(path).status_code, 200, path)

    def test_unknown_route_is_404(self):
        self.assertEqual(self.c.get("/api/definitely-not-a-route").status_code, 404)

    def test_missing_page_gets_the_site_404(self):
        r = self.c.get("/no-such-page")
        self.assertEqual(r.status_code, 404)
        self.assertIn("This page is not here", r.text)

    def test_reel_manifest_served(self):
        r = self.c.get("/reel/index.json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("files", r.json())


if __name__ == "__main__":
    unittest.main()
