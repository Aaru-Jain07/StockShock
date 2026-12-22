"""Accounts for the sign-in page: email + password, forgot/reset password, one-time codes by phone, and
"Continue with Google / Microsoft / GitHub / Apple".

- Passwords: PBKDF2-SHA256 (200k rounds, per-user salt), compared in constant time. Never stored or logged in clear.
- Sessions: a random 32-byte token; only its SHA-256 is stored.
- Reset / phone codes: 6 digits, only their hash is stored, 10-minute expiry, single use, 5 wrong tries burns the code,
  at most 3 codes per address per 15 minutes. The code goes out by email (Brevo API or SMTP) or SMS (Twilio) from .env.
  With no email/SMS keys on this server (a hackathon laptop), the API returns the code as `demo_code` and the UI shows
  it labelled as a demo, so the flow still works end to end. Set SS_AUTH_DEMO_CODES=0 to switch that off.
- Social sign-in: Google with Google Identity Services (GOOGLE_CLIENT_ID; the ID token is verified with Google), and an
  OAuth 2.0 authorization-code flow for Google / Microsoft / GitHub / Apple when <PROVIDER>_CLIENT_ID and
  <PROVIDER>_CLIENT_SECRET are set. A provider without keys reports `configured: false`; the UI then offers a clearly
  labelled on-device demo account instead of pretending to talk to the provider.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import urllib.parse
import urllib.request

from . import notify as _notify  # noqa: F401 - importing it loads .env, so provider keys are visible here
from .store import LOCK, db

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT, hash TEXT, provider TEXT NOT NULL DEFAULT 'password',
  phone TEXT, created REAL NOT NULL, last_login REAL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, created REAL NOT NULL, expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, target TEXT NOT NULL, purpose TEXT NOT NULL CHECK (purpose IN ('reset','phone')),
  code_hash TEXT NOT NULL, created REAL NOT NULL, expires REAL NOT NULL, tries INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS oauth_state (state TEXT PRIMARY KEY, provider TEXT NOT NULL, created REAL NOT NULL);
"""
_ready = False
EMAIL = re.compile(r"[^@\s]{1,64}@[^@\s]{1,190}\.[a-zA-Z]{2,}")
PHONE = re.compile(r"\+[1-9]\d{7,14}")
ROUNDS = 200_000

PROVIDERS = {
    "google": {"label": "Google", "auth": "https://accounts.google.com/o/oauth2/v2/auth", "token": "https://oauth2.googleapis.com/token",
               "scope": "openid email profile"},
    "microsoft": {"label": "Microsoft", "auth": "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
                  "token": "https://login.microsoftonline.com/common/oauth2/v2.0/token", "scope": "openid email profile"},
    "github": {"label": "GitHub", "auth": "https://github.com/login/oauth/authorize", "token": "https://github.com/login/oauth/access_token",
               "scope": "read:user user:email"},
    # Apple requires response_mode=form_post when it is asked for the name/email scopes: the callback arrives as a POST
    "apple": {"label": "Apple", "auth": "https://appleid.apple.com/auth/authorize", "token": "https://appleid.apple.com/auth/token",
              "scope": "name email", "extra": {"response_mode": "form_post"}},
}
for _k, _v in PROVIDERS.items():   # endpoint overrides (a self-hosted/test identity provider); normal use never sets these
    _v["auth"] = os.environ.get(f"SS_OAUTH_{_k.upper()}_AUTH", _v["auth"]); _v["token"] = os.environ.get(f"SS_OAUTH_{_k.upper()}_TOKEN", _v["token"])


def _db():
    global _ready
    c = db()
    if not _ready:
        with LOCK:
            c.executescript(SCHEMA)
        _ready = True
    return c


def _h(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def _kdf(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ROUNDS).hex()


def _email(v) -> str:
    e = str(v or "").strip().lower()
    if not EMAIL.fullmatch(e):
        raise ValueError("Enter a valid email.")
    return e


def _password(v) -> str:
    p = str(v or "")
    if len(p) < 6:
        raise ValueError("Use at least 6 characters.")
    if len(p) > 200:
        raise ValueError("Password is too long.")
    return p


def _session(email: str, name: str, provider: str, new: bool = False) -> dict:
    tok = secrets.token_urlsafe(32); now = time.time()
    with LOCK:
        c = _db()
        c.execute("INSERT INTO sessions VALUES (?,?,?,?)", (_h(tok), email, now, now + 30 * 86400))
        c.execute("UPDATE users SET last_login=? WHERE email=?", (now, email))
    return {"ok": True, "token": tok, "user": {"name": name, "email": email, "provider": provider}, "new": new}


def _demo_codes() -> bool:
    return os.environ.get("SS_AUTH_DEMO_CODES", "1") != "0"


# ------------------------------------------------------------------ email + password
def signup(email, password, name="") -> dict:
    email, password = _email(email), _password(password)
    name = (str(name or "").strip() or email.split("@")[0])[:40]
    salt = secrets.token_hex(16)
    with LOCK:
        c = _db()
        if c.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
            raise ValueError("An account with this email already exists.")
        c.execute("INSERT INTO users (email, name, salt, hash, provider, created) VALUES (?,?,?,?,?,?)",
                  (email, name, salt, _kdf(password, salt), "password", time.time()))
    return _session(email, name, "password", new=True)


def login(email, password) -> dict:
    email = _email(email); password = str(password or "")
    row = _db().execute("SELECT name, salt, hash, provider FROM users WHERE email=?", (email,)).fetchone()
    # same work whether or not the account exists, so timing does not reveal which emails are registered
    calc = _kdf(password, row["salt"] if row and row["salt"] else "00" * 16)
    if not row or not row["hash"] or not hmac.compare_digest(calc, row["hash"]):
        if row and not row["hash"]:
            raise ValueError(f"This account uses {PROVIDERS.get(row['provider'], {}).get('label', row['provider'])} sign-in. Use that button, or reset the password to add one.")
        raise ValueError("Wrong email or password.")
    return _session(email, row["name"], "password")


def me(token) -> dict:
    row = _db().execute("SELECT u.email, u.name, u.provider FROM sessions s JOIN users u ON u.email=s.email WHERE s.token_hash=? AND s.expires>?",
                        (_h(str(token or "")), time.time())).fetchone()
    if not row:
        raise ValueError("Session expired. Sign in again.")
    return {"ok": True, "user": dict(row)}


def whoami(token) -> dict | None:
    """The signed-in account for a session token (email, name, provider, phone), or None."""
    if not token:
        return None
    row = _db().execute("SELECT u.email, u.name, u.provider, u.phone FROM sessions s JOIN users u ON u.email=s.email "
                        "WHERE s.token_hash=? AND s.expires>?", (_h(str(token)), time.time())).fetchone()
    return dict(row) if row else None


DEMO_EMAIL = "judge@stockshock.demo"


def demo_session(ip: str = "") -> dict:
    """The 1-click judges' demo: a real server session on one shared, clearly-labelled demo account. It can plan and
    book into the ledger like any account, but has no verified email or phone, so it can never send an alert."""
    from . import guard
    guard.take("demo_ip", ip)
    with LOCK:
        c = _db()
        if not c.execute("SELECT 1 FROM users WHERE email=?", (DEMO_EMAIL,)).fetchone():
            c.execute("INSERT INTO users (email, name, provider, created) VALUES (?,?,?,?)", (DEMO_EMAIL, "Judge demo", "demo", time.time()))
    return _session(DEMO_EMAIL, "Judge demo", "demo", new=True)


def logout(token) -> dict:
    with LOCK:
        _db().execute("DELETE FROM sessions WHERE token_hash=?", (_h(str(token or "")),))
    return {"ok": True}


# ------------------------------------------------------------------ one-time codes (forgot password, phone sign-in)
def _issue(target: str, purpose: str) -> str:
    now = time.time()
    with LOCK:
        c = _db()
        n = c.execute("SELECT COUNT(*) FROM codes WHERE target=? AND purpose=? AND created>?", (target, purpose, now - 900)).fetchone()[0]
        if n >= 3:
            raise ValueError("Too many codes requested. Wait 15 minutes and try again.")
        code = f"{secrets.randbelow(1_000_000):06d}"
        c.execute("UPDATE codes SET used=1 WHERE target=? AND purpose=? AND used=0", (target, purpose))   # only the newest code works
        c.execute("INSERT INTO codes (target, purpose, code_hash, created, expires) VALUES (?,?,?,?,?)",
                  (target, purpose, _h(target + ":" + code), now, now + 600))
    return code


def _check(target: str, purpose: str, code) -> None:
    code = re.sub(r"\D", "", str(code or ""))
    with LOCK:
        c = _db()
        row = c.execute("SELECT id, code_hash, tries FROM codes WHERE target=? AND purpose=? AND used=0 AND expires>? ORDER BY id DESC LIMIT 1",
                        (target, purpose, time.time())).fetchone()
        if not row:
            raise ValueError("That code has expired. Ask for a new one.")
        if not hmac.compare_digest(_h(target + ":" + code), row["code_hash"]):
            c.execute("UPDATE codes SET tries=tries+1, used=CASE WHEN tries+1>=5 THEN 1 ELSE 0 END WHERE id=?", (row["id"],))
            raise ValueError("Wrong code." + (" Too many tries: ask for a new one." if row["tries"] + 1 >= 5 else ""))
        c.execute("UPDATE codes SET used=1 WHERE id=?", (row["id"],))


def _send(channel: str, target: str, text: str) -> bool:
    """Deliver straight through the notification rail's sender, in memory only (the code never lands in the outbox table)."""
    from . import notify
    if not notify.channels().get(channel):
        return False
    key = -secrets.randbelow(10**9) - 1
    notify._TARGETS[key] = target
    row = {"id": key, "channel": channel, "body": json.dumps({"event": "sign-in code", "text": text, "data": {}})}

    def go():
        try:
            notify._deliver(row)
        except Exception as e:  # noqa: BLE001 - logged, the user can ask again
            print("auth: code delivery failed:", type(e).__name__, e)
        finally:
            notify._TARGETS.pop(key, None)
    threading.Thread(target=go, daemon=True).start()
    return True


def forgot(email, ip: str = "") -> dict:
    from . import guard
    email = _email(email)
    guard.take("code_ip", ip)
    row = _db().execute("SELECT name FROM users WHERE email=?", (email,)).fetchone()
    out = {"ok": True, "message": "If that email has an account, a 6-digit code is on its way. It works for 10 minutes."}
    if not row:
        return out                              # same answer either way: no account enumeration
    guard.take("email_day")
    code = _issue(email, "reset")
    sent = _send("email", email, f"Your STOCKSHOCK password reset code is {code}. It expires in 10 minutes. If you didn't ask for it, ignore this email.")
    out["sent"] = sent
    if not sent and _demo_codes():
        out["demo_code"] = code
        out["message"] = "Email isn't configured on this server (BREVO_API_KEY or SMTP), so the code is shown here for the demo."
    return out


def reset(email, code, password) -> dict:
    email, password = _email(email), _password(password)
    _check(email, "reset", code)
    salt = secrets.token_hex(16)
    with LOCK:
        c = _db()
        row = c.execute("SELECT name, provider FROM users WHERE email=?", (email,)).fetchone()
        if not row:
            raise ValueError("No account for that email.")
        c.execute("UPDATE users SET salt=?, hash=? WHERE email=?", (salt, _kdf(password, salt), email))
        c.execute("DELETE FROM sessions WHERE email=?", (email,))      # a reset signs every other device out
    return _session(email, row["name"], "password")


def phone_start(phone, ip: str = "") -> dict:
    from . import guard
    phone = re.sub(r"[\s()-]", "", str(phone or ""))
    if not PHONE.fullmatch(phone):
        raise ValueError("Use the international format, e.g. +919876543210.")
    allowed = [x.strip() for x in os.environ.get("SS_SMS_PREFIXES", "+91").split(",") if x.strip()]
    if allowed and not any(phone.startswith(x) for x in allowed):   # premium-rate numbers abroad are the usual pumping target
        raise ValueError("Phone sign-in is open to Indian (+91) numbers for now. Use email or Google instead.")
    guard.take("code_ip", ip)           # one address cannot cycle through many numbers (SMS pumping)
    guard.take("sms_day")               # and the whole site has a daily SMS budget
    code = _issue(phone, "phone")
    sent = _send("sms", phone, f"Your STOCKSHOCK sign-in code is {code}. It expires in 10 minutes.")
    out = {"ok": True, "sent": sent, "message": "Code sent by SMS. It works for 10 minutes."}
    if not sent:
        if not _demo_codes():
            raise ValueError("SMS isn't configured on this server.")
        out.update(demo_code=code, message="SMS isn't configured on this server (Twilio in .env), so the code is shown here for the demo.")
    return out


def phone_verify(phone, code, name="") -> dict:
    phone = re.sub(r"[\s()-]", "", str(phone or ""))
    _check(phone, "phone", code)
    email = f"{phone}@phone.stockshock"
    with LOCK:
        c = _db()
        row = c.execute("SELECT name FROM users WHERE email=?", (email,)).fetchone()
        new = not row
        if new:
            c.execute("INSERT INTO users (email, name, provider, phone, created) VALUES (?,?,?,?,?)",
                      (email, (str(name or "").strip() or "Operator " + phone[-4:])[:40], "phone", phone, time.time()))
        nm = (row["name"] if row else (str(name or "").strip() or "Operator " + phone[-4:])[:40])
    return _session(email, nm, "phone", new=new)


# ------------------------------------------------------------------ social sign-in
def _apple_secret() -> str | None:
    """Apple's client secret is a short-lived ES256 JWT signed with your .p8 key (APPLE_TEAM_ID, APPLE_KEY_ID,
    APPLE_PRIVATE_KEY_PATH). Made fresh on demand, valid 1 hour. Needs the `cryptography` package."""
    team, kid, path, cid = (os.environ.get(k) for k in ("APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY_PATH", "APPLE_CLIENT_ID"))
    if not (team and kid and path and cid):
        return None
    try:
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
        key = serialization.load_pem_private_key(open(os.path.expanduser(path), "rb").read(), password=None)
        b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
        now = int(time.time())
        head = b64(json.dumps({"alg": "ES256", "kid": kid}).encode())
        body = b64(json.dumps({"iss": team, "iat": now, "exp": now + 3600, "aud": "https://appleid.apple.com", "sub": cid}).encode())
        r, s_ = decode_dss_signature(key.sign(f"{head}.{body}".encode(), ec.ECDSA(hashes.SHA256())))
        return f"{head}.{body}.{b64(r.to_bytes(32, 'big') + s_.to_bytes(32, 'big'))}"
    except Exception as e:  # noqa: BLE001
        print("auth: could not sign the Apple client secret:", type(e).__name__, e)
        return None


def _keys(p: str):
    cid, sec = os.environ.get(f"{p.upper()}_CLIENT_ID"), os.environ.get(f"{p.upper()}_CLIENT_SECRET")
    if p == "apple" and cid and not sec:
        sec = _apple_secret()
    return cid, sec


def config() -> dict:
    from . import notify
    ch = notify.channels()
    prov = []
    for k, v in PROVIDERS.items():
        cid, sec = _keys(k)
        prov.append({"id": k, "label": v["label"], "configured": bool(cid and sec) or (k == "google" and bool(cid)),
                     "gis": k == "google" and bool(cid) and not sec})
    return {"providers": prov, "google_client_id": os.environ.get("GOOGLE_CLIENT_ID") or None,
            "email_codes": bool(ch.get("email")), "sms_codes": bool(ch.get("sms")), "demo_codes": _demo_codes()}


def _upsert_social(email: str, name: str, provider: str) -> dict:
    email = _email(email)
    with LOCK:
        c = _db()
        row = c.execute("SELECT name FROM users WHERE email=?", (email,)).fetchone()
        if not row:
            c.execute("INSERT INTO users (email, name, provider, created) VALUES (?,?,?,?)", (email, (name or email.split("@")[0])[:40], provider, time.time()))
    return _session(email, row["name"] if row else (name or email.split("@")[0])[:40], provider, new=not row)


def _get_json(url: str, data: bytes | None = None, headers: dict | None = None) -> dict:
    req = urllib.request.Request(url, data=data, headers={"Accept": "application/json", "User-Agent": "STOCKSHOCK", **(headers or {})})
    with urllib.request.urlopen(req, timeout=8) as r:
        return json.loads(r.read() or b"{}")


def google_id_token(credential) -> dict:
    """Google Identity Services button → ID token. Verified by Google's tokeninfo endpoint, then audience + issuer checked here."""
    cid = os.environ.get("GOOGLE_CLIENT_ID")
    if not cid:
        raise ValueError("Google sign-in isn't configured on this server (GOOGLE_CLIENT_ID).")
    try:
        info = _get_json("https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(str(credential or "")))
    except Exception:
        raise ValueError("Google could not verify that sign-in. Try again.")
    if info.get("aud") != cid or info.get("iss") not in ("accounts.google.com", "https://accounts.google.com") or str(info.get("email_verified")) != "true":
        raise ValueError("That Google sign-in is not for this app.")
    return _upsert_social(info["email"], info.get("name") or "", "google")


def oauth_start(provider, redirect_uri) -> dict:
    p = PROVIDERS.get(str(provider))
    cid, sec = _keys(str(provider))
    if not p or not (cid and sec):
        raise ValueError(f"{p['label'] if p else provider} sign-in isn't configured on this server.")
    state = secrets.token_urlsafe(24)
    with LOCK:
        c = _db(); c.execute("DELETE FROM oauth_state WHERE created<?", (time.time() - 600,))
        c.execute("INSERT INTO oauth_state VALUES (?,?,?)", (state, provider, time.time()))
    q = {"client_id": cid, "redirect_uri": redirect_uri, "response_type": "code", "scope": p["scope"], "state": state, **p.get("extra", {})}
    return {"_redirect": p["auth"] + "?" + urllib.parse.urlencode(q)}


def oauth_callback(provider, code, state, redirect_uri, user_json=None) -> dict:
    """Exchange the code, read the verified email, and hand the session back to signin.html in the URL fragment."""
    back = "/signin.html#"
    try:
        p = PROVIDERS[str(provider)]; cid, sec = _keys(str(provider))
        with LOCK:
            c = _db(); ok = c.execute("SELECT 1 FROM oauth_state WHERE state=? AND provider=? AND created>?", (str(state or ""), provider, time.time() - 600)).fetchone()
            c.execute("DELETE FROM oauth_state WHERE state=?", (str(state or ""),))
        if not ok:
            raise ValueError("Sign-in expired. Try again.")
        tok = _get_json(p["token"], urllib.parse.urlencode({"client_id": cid, "client_secret": sec, "code": code, "redirect_uri": redirect_uri,
                                                             "grant_type": "authorization_code"}).encode(),
                        {"Content-Type": "application/x-www-form-urlencoded"})
        if provider == "github":
            h = {"Authorization": "Bearer " + tok.get("access_token", "")}
            u = _get_json("https://api.github.com/user", headers=h)
            em = next((e["email"] for e in _get_json("https://api.github.com/user/emails", headers=h) if e.get("primary") and e.get("verified")), None)
            email, name = em, u.get("name") or u.get("login") or ""
        else:   # OIDC: the id_token came straight from the provider's token endpoint over TLS, so its claims can be read directly
            part = tok.get("id_token", "").split(".")[1]
            claims = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
            if claims.get("aud") != cid:
                raise ValueError("Sign-in was not for this app.")
            email, name = claims.get("email") or claims.get("preferred_username"), claims.get("name") or ""
            if provider == "apple" and user_json:   # Apple sends the name once, on the very first sign-in, as a form field
                try:
                    n = json.loads(user_json).get("name") or {}
                    name = name or " ".join(x for x in (n.get("firstName"), n.get("lastName")) if x)
                except (ValueError, AttributeError):
                    pass
        if not email:
            raise ValueError("That account did not share a verified email.")
        s = _upsert_social(email, name, provider)
        frag = urllib.parse.urlencode({"token": s["token"], "name": s["user"]["name"], "email": s["user"]["email"], "provider": provider, "new": int(s["new"])})
    except Exception as e:  # noqa: BLE001 - the page shows the message
        frag = urllib.parse.urlencode({"error": str(e) if isinstance(e, ValueError) else "Sign-in failed. Try again."})
    return {"_redirect": back + frag}
