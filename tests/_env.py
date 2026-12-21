"""Shared setup: run the engine against a throwaway database and cache, never the real backend/var files."""
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp(prefix="stockshock-test-")
os.environ["STOCKSHOCK_DB"] = os.path.join(TMP, "test.db")
os.environ["STOCKSHOCK_CACHE"] = os.path.join(TMP, "cache")
os.environ["SS_AUTH_DEMO_CODES"] = "1"
for k in [k for k in os.environ if k.startswith(("TWILIO_", "SMTP_", "BREVO_", "EMAIL_FROM", "SS_WEBHOOK", "SS_ALERT_"))]:
    del os.environ[k]          # tests never send a real SMS, email or webhook
sys.path.insert(0, os.path.join(ROOT, "backend"))
FRONTEND = os.path.join(ROOT, "frontend")
