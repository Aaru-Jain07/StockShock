# Real sign-in with Google, Microsoft, GitHub and Apple

STOCKSHOCK never ships anyone's keys. Each provider gives **you** a client ID (and usually a secret) for **your** app;
put them in `.env` with `python others/setup_signin.py` and restart the server. A configured provider's button stops
showing **DEMO** and signs real accounts in. Redirect URLs below use `http://localhost:8000`; when you deploy, use your
public address and set `SS_PUBLIC_URL=https://your.domain` in `.env`.

## Google (about 5 minutes, free)
1. Open **console.cloud.google.com** → create or pick a project.
2. **APIs & Services → OAuth consent screen**: User type *External*, app name *STOCKSHOCK*, your email. While it is in
   *Testing*, add the Gmail accounts that may sign in under **Test users** (or press *Publish app* to allow anyone).
3. **Credentials → Create credentials → OAuth client ID → Web application**.
   - Authorized JavaScript origins: `http://localhost:8000`
   - Authorized redirect URIs: `http://localhost:8000/api/auth/oauth/google/callback`
4. Copy the **Client ID** → `GOOGLE_CLIENT_ID`. Two ways to sign in:
   - ID only → the official **Sign in with Google** button appears (Google Identity Services; the server verifies the token with Google).
   - ID + **Client secret** (`GOOGLE_CLIENT_SECRET`) → our own button and a redirect flow.

## Microsoft (Outlook / Hotmail / work accounts, free)
1. **entra.microsoft.com → App registrations → New registration**.
2. Supported accounts: *Accounts in any organizational directory and personal Microsoft accounts*.
3. Redirect URI: platform **Web**, `http://localhost:8000/api/auth/oauth/microsoft/callback`.
4. **Overview** → copy *Application (client) ID* → `MICROSOFT_CLIENT_ID`.
5. **Certificates & secrets → New client secret** → copy the **Value** (not the ID) → `MICROSOFT_CLIENT_SECRET`.

## GitHub (free)
1. **github.com/settings/developers → OAuth Apps → New OAuth App**.
2. Homepage URL `http://localhost:8000`; Authorization callback URL `http://localhost:8000/api/auth/oauth/github/callback`.
3. Copy **Client ID** → `GITHUB_CLIENT_ID`; **Generate a new client secret** → `GITHUB_CLIENT_SECRET`.

## Apple (needs the paid Apple Developer Program and a real https domain)
Apple refuses `localhost` and plain `http`, so Sign in with Apple works once the site is deployed (or behind an https
tunnel such as Cloudflare Tunnel) on a domain you control.
1. **developer.apple.com → Certificates, IDs & Profiles → Identifiers**: an App ID with *Sign in with Apple*, then a
   **Services ID** (this is `APPLE_CLIENT_ID`, e.g. `com.yourteam.stockshock.web`). Configure it: your domain and the
   return URL `https://your.domain/api/auth/oauth/apple/callback`.
2. **Keys → +** with *Sign in with Apple* → download the `.p8` file (once only). Note the **Key ID** → `APPLE_KEY_ID`.
3. Your **Team ID** (top right of the developer site) → `APPLE_TEAM_ID`; the `.p8` path → `APPLE_PRIVATE_KEY_PATH`.
4. `pip install cryptography` — the server signs Apple's short-lived client secret from the `.p8` key itself.

## Reset codes and phone codes
- Email (forgot password): `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. With Gmail use an
  *App password* (Google Account → Security → 2-Step Verification → App passwords).
- SMS (phone sign-in): `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (Indian numbers also need DLT registration).
- Once both work, set `SS_AUTH_DEMO_CODES=0` so codes are never shown on screen.

## Security notes
- Secrets stay in `.env` on the server; the browser only ever sees the Google client ID (which is public by design).
- Every redirect carries a one-time `state` (10 minutes) checked on return; ID tokens are checked for your client ID.
- Sessions are random tokens stored hashed; a password reset signs out every other device.
