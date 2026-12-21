"""Outbound real-world notifications: transactional outbox -> background worker -> webhook / SMS / WhatsApp / email.

* Every event is written to the outbox first (durable), then delivered by a worker with exponential backoff.
* Webhooks are HMAC-SHA256 signed (header X-Stockshock-Signature: t=<unix>,v1=<hex of "t.body">) and
  SSRF-guarded (https only, host must resolve to a public address).
* Keys live only in the server environment. With no keys the row is kept as 'skipped_no_keys' and the UI says so.

Environment:  SS_WEBHOOK_URL, SS_WEBHOOK_SECRET
              TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (SMS), TWILIO_WHATSAPP_FROM (e.g. whatsapp:+14155238886)
              BREVO_API_KEY + EMAIL_FROM (HTTPS; use this on Render's free plan, which blocks SMTP ports)
              or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
              SS_ALERT_SMS_TO / SS_ALERT_EMAIL_TO / SS_ALERT_WHATSAPP_TO (defaults when the UI gives no recipient)"""
from __future__ import annotations

import base64
import hashlib
import hmac
import ipaddress
import json
import os
import re
import smtplib
import socket
import threading
import time
import urllib.parse
import urllib.request
from email.message import EmailMessage

from .store import LOCK, db

def _load_env():
    """Read KEY=value lines from .env (repo root or backend/) without overriding real environment variables."""
    here = os.path.dirname(os.path.abspath(__file__))
    for path in (os.path.join(here, "..", "..", ".env"), os.path.join(here, "..", ".env")):
        try:
            with open(path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        if v.strip():
                            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
        except OSError:
            pass


_load_env()
MAX_ATTEMPTS = 5
_started = False
_recent: list[float] = []


def channels() -> dict:
    e = os.environ.get
    tw = bool(e("TWILIO_ACCOUNT_SID") and e("TWILIO_AUTH_TOKEN"))
    return {"webhook": bool(e("SS_WEBHOOK_URL")), "sms": tw and bool(e("TWILIO_FROM")),
            "whatsapp": tw and bool(e("TWILIO_WHATSAPP_FROM")), "email": bool((e("BREVO_API_KEY") or e("SMTP_HOST")) and (e("EMAIL_FROM") or e("SMTP_FROM")))}


def email_via() -> str:
    """Which email route is live: Brevo's HTTPS API (works on Render's free plan, which blocks SMTP ports) or SMTP."""
    e = os.environ.get
    return "brevo" if e("BREVO_API_KEY") else "smtp" if e("SMTP_HOST") else ""


def _brevo(sender: str, to: str, subject: str, text: str) -> None:
    name, addr = ("STOCKSHOCK", sender)
    if "<" in sender and sender.endswith(">"):
        name, addr = sender[:sender.index("<")].strip() or "STOCKSHOCK", sender[sender.index("<") + 1:-1].strip()
    body = json.dumps({"sender": {"name": name, "email": addr}, "to": [{"email": to}], "subject": subject, "textContent": text}).encode()
    req = urllib.request.Request("https://api.brevo.com/v3/smtp/email", data=body, method="POST",
                                 headers={"api-key": os.environ["BREVO_API_KEY"], "Content-Type": "application/json", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        if r.status >= 300:
            raise RuntimeError(f"Brevo HTTP {r.status}")


def _safe_url(url: str) -> str:
    u = urllib.parse.urlparse(url)
    if u.scheme != "https" or not u.hostname:
        raise ValueError("webhook must be an https URL")
    for info in socket.getaddrinfo(u.hostname, u.port or 443, proto=socket.IPPROTO_TCP):
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
            raise ValueError("webhook host resolves to a private address (SSRF guard)")
    return url


def _clean_target(channel: str, to: str | None) -> str | None:
    to = (to or "").strip()
    if not to:
        return os.environ.get({"sms": "SS_ALERT_SMS_TO", "email": "SS_ALERT_EMAIL_TO", "whatsapp": "SS_ALERT_WHATSAPP_TO"}.get(channel, ""), "") or None
    if channel in ("sms", "whatsapp") and not re.fullmatch(r"\+[1-9]\d{7,14}", to):
        raise ValueError("phone number must be in international format, e.g. +919876543210")
    if channel == "email" and not re.fullmatch(r"[^@\s]{1,64}@[^@\s]{1,190}\.[a-zA-Z]{2,}", to):
        raise ValueError("invalid email address")
    return to


def enqueue(event: str, text: str, data: dict | None = None, to: dict | None = None, only: list | None = None) -> dict:
    """Write one outbox row per channel. Rate-limited to 30 events a minute so it can never be used to spam."""
    now = time.time()
    with LOCK:
        _recent[:] = [t for t in _recent if now - t < 60]
        if len(_recent) >= 30:
            raise ValueError("rate limit: at most 30 alerts a minute")
        _recent.append(now)
    ch, to = channels(), to or {}
    body = json.dumps({"event": event, "text": str(text)[:600], "data": data or {}, "at": int(now)}, ensure_ascii=False)
    ids = []
    for name in (only or ["webhook", "sms", "whatsapp", "email"]):
        if name not in ch:
            continue
        target = os.environ.get("SS_WEBHOOK_URL") if name == "webhook" else _clean_target(name, to.get(name))
        status = "pending" if ch[name] and target else "skipped_no_keys"
        with LOCK:
            cur = db().execute("INSERT INTO outbox (event, channel, target, body, status, created) VALUES (?,?,?,?,?,?)",
                               (event, name, _mask(target), body, status, now))
            ids.append(cur.lastrowid)
        if status == "pending":
            _TARGETS[ids[-1]] = target
    _wake.set()
    return {"queued": ids, "channels": ch}


_TARGETS: dict = {}           # full recipients kept in memory only; the table stores them masked
_wake = threading.Event()


def _mask(t: str | None) -> str | None:
    if not t:
        return None
    if t.startswith("http"):
        u = urllib.parse.urlparse(t); return f"{u.scheme}://{u.hostname}/…"
    if "@" in t:
        a, b = t.split("@", 1); return a[:2] + "…@" + b
    return t[:4] + "…" + t[-3:]


def _deliver(row) -> None:
    e = os.environ.get
    msg = json.loads(row["body"])
    target = _TARGETS.get(row["id"])
    if not target:
        raise RuntimeError("recipient no longer in memory (server restarted)")
    if row["channel"] == "webhook":
        t = str(int(time.time())); raw = row["body"].encode()
        sig = hmac.new((e("SS_WEBHOOK_SECRET") or "").encode(), t.encode() + b"." + raw, hashlib.sha256).hexdigest()
        req = urllib.request.Request(_safe_url(target), data=raw, method="POST", headers={
            "Content-Type": "application/json", "X-Stockshock-Event": msg["event"], "X-Stockshock-Signature": f"t={t},v1={sig}",
            "Idempotency-Key": f"ss-{row['id']}"})
        with urllib.request.urlopen(req, timeout=6) as r:
            if r.status >= 300:
                raise RuntimeError(f"HTTP {r.status}")
    elif row["channel"] in ("sms", "whatsapp"):
        sid = e("TWILIO_ACCOUNT_SID")
        frm = e("TWILIO_FROM") if row["channel"] == "sms" else e("TWILIO_WHATSAPP_FROM")
        to = target if row["channel"] == "sms" else ("whatsapp:" + target if not target.startswith("whatsapp:") else target)
        data = urllib.parse.urlencode({"From": frm, "To": to, "Body": "STOCKSHOCK · " + msg["text"]}).encode()
        auth = base64.b64encode(f"{sid}:{e('TWILIO_AUTH_TOKEN')}".encode()).decode()
        req = urllib.request.Request(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", data=data,
                                     headers={"Authorization": "Basic " + auth})
        with urllib.request.urlopen(req, timeout=8) as r:
            if r.status >= 300:
                raise RuntimeError(f"Twilio HTTP {r.status}")
    elif row["channel"] == "email":
        sender, subject = e("EMAIL_FROM") or e("SMTP_FROM"), f"STOCKSHOCK · {msg['event']}"
        text = msg["text"] + "\n\n" + json.dumps(msg["data"], indent=2, ensure_ascii=False)
        if e("BREVO_API_KEY"):
            _brevo(sender, target, subject, text)
            return
        m = EmailMessage(); m["From"] = sender; m["To"] = target; m["Subject"] = subject
        m.set_content(text)
        with smtplib.SMTP(e("SMTP_HOST"), int(e("SMTP_PORT") or 587), timeout=8) as s:
            s.starttls()
            if e("SMTP_USER"):
                s.login(e("SMTP_USER"), e("SMTP_PASS") or "")
            s.send_message(m)


def _worker():
    while True:
        _wake.wait(5); _wake.clear()
        now = time.time()
        with LOCK:
            rows = db().execute("SELECT * FROM outbox WHERE status IN ('pending','retrying') AND next_at <= ? ORDER BY id LIMIT 20", (now,)).fetchall()
        for r in rows:
            try:
                _deliver(r)
                with LOCK:
                    db().execute("UPDATE outbox SET status='delivered', attempts=attempts+1, delivered=?, last_error=NULL WHERE id=?", (time.time(), r["id"]))
                _TARGETS.pop(r["id"], None)
            except ValueError as ex:          # SSRF guard / bad recipient: never retry
                with LOCK:
                    db().execute("UPDATE outbox SET status='blocked', attempts=attempts+1, last_error=? WHERE id=?", (str(ex)[:200], r["id"]))
            except Exception as ex:
                n = r["attempts"] + 1
                st = "dead" if n >= MAX_ATTEMPTS else "retrying"
                with LOCK:
                    db().execute("UPDATE outbox SET status=?, attempts=?, next_at=?, last_error=? WHERE id=?",
                                 (st, n, time.time() + 5 * 2 ** n, f"{type(ex).__name__}: {ex}"[:200], r["id"]))


def start():
    global _started
    with LOCK:
        if _started:
            return
        _started = True
    db().execute("UPDATE outbox SET status='dead', last_error='server restarted before delivery' WHERE status IN ('pending','retrying')")
    threading.Thread(target=_worker, daemon=True, name="ss-outbox").start()


def status(limit: int = 30) -> dict:
    with LOCK:
        rows = [dict(r) for r in db().execute("SELECT id, event, channel, target, status, attempts, last_error, created, delivered, body "
                                               "FROM outbox ORDER BY id DESC LIMIT ?", (int(limit),)).fetchall()]
    for r in rows:
        r["text"] = json.loads(r.pop("body")).get("text", "")
    return {"channels": channels(), "rows": rows,
            "note": "Keys stay on the server. Without keys each alert is recorded as skipped_no_keys instead of failing."}
