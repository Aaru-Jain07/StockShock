"""Zero-dependency server (Python standard library only) for running STOCKSHOCK locally.

    python backend/dev_server.py            then open http://localhost:8000

Serves the website from ../frontend and the same /api routes as app.py (without /docs).
"""
from __future__ import annotations

import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from stockshock.api_core import dumps, handle

STATIC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=STATIC, **k)

    def end_headers(self):
        # never let the browser keep an old copy of the site: every reload gets the current files
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def _api(self, params: dict):
        route = urlparse(self.path).path[len("/api/"):].strip("/")
        params = {k: v for k, v in params.items() if not str(k).startswith("_")}   # the server alone sets _ip, _auth
        params["_origin"] = f"http://{self.headers.get('Host', 'localhost:8000')}"
        params["_ip"] = (self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0])
        authz = self.headers.get("Authorization", "")
        if authz.lower().startswith("bearer "):
            params["_auth"] = authz[7:].strip()
        code, body = handle(route, params)
        if code == 200 and isinstance(body, dict) and body.get("_redirect"):   # OAuth hops are browser redirects
            self.send_response(302); self.send_header("Location", body["_redirect"]); self.end_headers(); return
        data = dumps(body)
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api/"):
            q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
            return self._api(q)
        return super().do_GET()

    def send_error(self, code, message=None, explain=None):
        # a missing page gets the site's own 404 page (the same one FastAPI's static mount serves on Render)
        page = os.path.join(STATIC, "404.html")
        if code == 404 and self.command == "GET" and not self.path.startswith("/api/") and os.path.isfile(page):
            with open(page, "rb") as f:
                data = f.read()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().send_error(code, message, explain)

    def do_POST(self):
        if self.path.startswith("/api/"):
            n = int(self.headers.get("Content-Length", 0) or 0)
            raw = self.rfile.read(n) or b"{}"
            if "application/x-www-form-urlencoded" in (self.headers.get("Content-Type") or ""):   # Apple's form_post callback
                body = {k: v[0] for k, v in parse_qs(raw.decode("utf-8", "replace")).items()}
            else:
                try:
                    body = json.loads(raw)
                except json.JSONDecodeError:
                    body = {}
            return self._api(body)
        self.send_error(404)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()


if __name__ == "__main__":
    import threading
    threading.Thread(target=lambda: handle("warm", {}), daemon=True).start()
    port = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8000))
    print(f"STOCKSHOCK running on http://localhost:{port}")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
