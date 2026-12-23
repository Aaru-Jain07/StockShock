"""Abuse limits for everything that costs money or writes shared state: alerts (SMS, WhatsApp, email), sign-in codes and
ledger writes. In-memory sliding windows (one server process), so a restart resets them; the caps are sized so a real
judge or user never meets them while a script cannot turn the site into a spam relay or pump SMS to premium numbers.

The servers (backend/main.py, backend/dev_server.py) pass the caller's address as params["_ip"] and the bearer token as
params["_auth"]; anything a client sends under a leading underscore is dropped before that."""
from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque

_LOCK = threading.Lock()
_HITS: "defaultdict[str, deque]" = defaultdict(deque)

# (limit, window seconds) per bucket; the daily totals can be raised on the host with env vars if a pilot needs more
LIMITS = {
    "code_ip": (6, 3600),            # sign-in or reset codes asked for from one address, per hour
    "sms_day": (int(os.environ.get("SS_SMS_DAILY_CAP", "150")), 86400),      # every SMS / WhatsApp code the site sends a day
    "email_day": (int(os.environ.get("SS_EMAIL_DAILY_CAP", "300")), 86400),  # every email code a day
    "alert_user_min": (3, 60),       # alerts one account sends a minute
    "alert_user_day": (20, 86400),   # ... and a day
    "alert_day": (int(os.environ.get("SS_ALERT_DAILY_CAP", "300")), 86400),  # every alert the site sends a day
    "demo_ip": (40, 3600),           # judge-demo sessions from one address, per hour
    "ledger_user": (240, 3600),      # ledger writes one account makes an hour (a whole booked plan is ~50)
}


class Limited(Exception):
    """Too many requests: answered as HTTP 429."""


def take(bucket: str, key: str = "") -> None:
    """Count one use of `bucket` for `key`, or raise Limited if the window is full (the use is not counted then)."""
    limit, window = LIMITS[bucket]
    now = time.time()
    with _LOCK:
        q = _HITS[f"{bucket}:{key}"]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            wait = int(window - (now - q[0])) + 1
            raise Limited(f"Too many requests. Try again in {wait // 60 + 1} min." if wait > 90 else f"Too many requests. Try again in {wait} s.")
        q.append(now)


def reset() -> None:
    """Tests only: forget every count."""
    with _LOCK:
        _HITS.clear()


SOCIAL = {"google", "microsoft", "github", "apple"}   # these providers verify the email address themselves


def verified_contacts(user: dict) -> dict:
    """The only places an account's alerts may go: its own email if a provider verified it, its own phone if it signed in
    with a code sent to that phone. A password account (email never verified) or the judge demo gets none, so nobody can
    sign up with someone else's address and use the site to message them."""
    out = {}
    prov = str(user.get("provider") or "")
    if prov in SOCIAL and user.get("email"):
        out["email"] = user["email"]
    if prov == "phone" and user.get("phone"):
        out["sms"] = user["phone"]
        out["whatsapp"] = user["phone"]
    return out
