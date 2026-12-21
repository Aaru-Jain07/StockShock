"""Turn on REAL "Continue with Google / Microsoft / GitHub / Apple" sign-in, plus emailed reset codes and SMS codes.

    python others/setup_signin.py

It asks only for the providers you want, never echoes secrets, and writes them to .env at the repo root
(.env is git-ignored). Restart the server afterwards. Full click-by-click steps: docs/SIGNIN_SETUP.md
"""
import getpass
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV = os.path.join(ROOT, ".env")


def read_env() -> dict:
    out = {}
    if os.path.exists(ENV):
        for ln in open(ENV, encoding="utf-8"):
            if "=" in ln and not ln.lstrip().startswith("#"):
                k, v = ln.rstrip("\n").split("=", 1)
                out[k.strip()] = v
    return out


def ask(label, secret=False, default=""):
    shown = " [keep current]" if default else ""
    v = (getpass.getpass if secret else input)(f"  {label}{shown}: ").strip()
    return v or default


def main():
    env = read_env()
    base = ask("Public address of the site (Enter for http://localhost:8000)", default=env.get("SS_PUBLIC_URL", "")) or ""
    if base:
        env["SS_PUBLIC_URL"] = base.rstrip("/")
    site = (base or "http://localhost:8000").rstrip("/")
    print(f"\nRegister these redirect / callback URLs with each provider:\n"
          f"  Google     {site}/api/auth/oauth/google/callback   (and JavaScript origin {site})\n"
          f"  Microsoft  {site}/api/auth/oauth/microsoft/callback\n"
          f"  GitHub     {site}/api/auth/oauth/github/callback\n"
          f"  Apple      {site}/api/auth/oauth/apple/callback   (Apple needs a real https domain, not localhost)\n")
    for p, fields in [("GOOGLE", ["CLIENT_ID", "CLIENT_SECRET"]), ("MICROSOFT", ["CLIENT_ID", "CLIENT_SECRET"]),
                      ("GITHUB", ["CLIENT_ID", "CLIENT_SECRET"]), ("APPLE", ["CLIENT_ID", "TEAM_ID", "KEY_ID", "PRIVATE_KEY_PATH"])]:
        if input(f"Set up {p.title()} sign-in? [y/N] ").strip().lower() != "y":
            continue
        for f in fields:
            k = f"{p}_{f}"
            env[k] = ask(k, secret=f == "CLIENT_SECRET", default=env.get(k, ""))
    if input("Email codes and alerts through Brevo's API (works on Render's free plan)? [y/N] ").strip().lower() == "y":
        env["BREVO_API_KEY"] = ask("BREVO_API_KEY", secret=True, default=env.get("BREVO_API_KEY", ""))
        env["EMAIL_FROM"] = ask("EMAIL_FROM (a sender address verified in Brevo)", default=env.get("EMAIL_FROM", ""))
    elif input("Email password-reset codes by SMTP instead (e.g. Gmail app password; blocked on Render's free plan)? [y/N] ").strip().lower() == "y":
        for k, sec in [("SMTP_HOST", False), ("SMTP_PORT", False), ("SMTP_USER", False), ("SMTP_PASS", True), ("SMTP_FROM", False)]:
            env[k] = ask(k, secret=sec, default=env.get(k, "smtp.gmail.com" if k == "SMTP_HOST" else "587" if k == "SMTP_PORT" else ""))
    if input("Text phone sign-in codes by Twilio SMS? [y/N] ").strip().lower() == "y":
        for k, sec in [("TWILIO_ACCOUNT_SID", False), ("TWILIO_AUTH_TOKEN", True), ("TWILIO_FROM", False)]:
            env[k] = ask(k, secret=sec, default=env.get(k, ""))
    if input("Hide on-screen demo codes now that real delivery is set up? [y/N] ").strip().lower() == "y":
        env["SS_AUTH_DEMO_CODES"] = "0"
    with open(ENV, "w", encoding="utf-8") as f:
        f.write("# STOCKSHOCK keys: never commit this file\n" + "".join(f"{k}={v}\n" for k, v in env.items() if v != ""))
    print(f"\nSaved {ENV}. Restart: python backend/dev_server.py — the sign-in buttons switch from DEMO to LIVE.")


if __name__ == "__main__":
    main()
