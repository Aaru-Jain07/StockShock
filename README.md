<div align="center">

<img src="docs/hero.svg" alt="STOCKSHOCK — inventory, invested" width="100%">

**Code:** https://github.com/Aaru-Jain07/StockShock

### Forecast travel demand, test the plan on 60 possible futures, and invest the pre-buy budget like a risk-managed portfolio, **with every number coming from the engine**.

![VoyageHack](https://img.shields.io/badge/VoyageHack-4.0-ffd21f?style=for-the-badge&labelColor=07060f)
![Track](https://img.shields.io/badge/TBO-Inventory%20Optimisation-ff3d81?style=for-the-badge&labelColor=07060f)
![Python](https://img.shields.io/badge/Python-3.10%2B-2ee6f0?style=for-the-badge&labelColor=07060f&logo=python&logoColor=2ee6f0)
![Cities](https://img.shields.io/badge/cities-171%2C567-9d7bff?style=for-the-badge&labelColor=07060f)
![Futures](https://img.shields.io/badge/futures%20per%20plan-60-3ee8a4?style=for-the-badge&labelColor=07060f)
![Languages](https://img.shields.io/badge/languages-17%20(13%20Indian)-ffe45c?style=for-the-badge&labelColor=07060f)
![Version](https://img.shields.io/badge/version-v21-f4efe6?style=for-the-badge&labelColor=07060f)

**VoyageHack 4.0 · TBO Inventory Optimisation track**

**Team _Table For Two_ — Aaradhya Jain · Aaditya Kore · Dwarkadas J. Sanghvi College of Engineering, Mumbai**

<img src="docs/demo.gif" alt="STOCKSHOCK, cut from the pitch video: the ad, the title, the season proof, the overview map, a hotel plan, buy more or less, the stress lab, the ledger, 17 languages, what is next" width="88%">

**Live:** https://stockshock.onrender.com/ · **🎬 Video pitch:** [docs/pitch.mp4](docs/pitch.mp4) · **Deck, document and links:** [Submission ↓](#-submission)

</div>

---

## ⚡ 60-second summary for judges

| | |
|---|---|
| **What it is** | A travel company pre-buys hotel rooms, flight seats, transfers and experiences weeks ahead. Buy too few and you sell out; buy too many and you are left with unsold stock. STOCKSHOCK forecasts demand for every product and week (likely, low and high), tests a buy plan on **60 possible futures**, and picks how much to buy with an optimiser that caps the worst-5% loss. It then books the plan into a **double-entry, hash-chained ledger** and proves it by replaying the same weeks a year earlier against today's rule. |
| **Try it** | `python backend/dev_server.py` → http://localhost:8000 → **▶ Judges: 1-click demo + 2-minute tour**. That opens a labelled on-device demo account and walks the command centre in 8 steps. |
| **Proof (computed live)** | The engine replays the **2025–26 season** in **four cities** (Goa, Dubai, Bali, London), every 8-week window planned with only the data available then and scored on what sold, same budget for every plan: **₹22.09 Cr** profit against **₹13.95 Cr** for today's rule (**+58%**), and **+48%** against a fair second baseline that buys the same forecast with no optimiser (₹14.89 Cr). It won **78 of 92 windows** (6 tied, 8 lost). Per city: Goa +110%, Dubai +37%, Bali +99%, London +50%. Business case: about **₹6.1 L extra profit per ₹1 Cr pre-bought**. Open `/api/proof/cities`, `/api/proof?dest=goa`, or the Stress lab for any city. Simulated booking history, see below. |
| **Never worse** | A plan never expects to earn less, or to serve a **smaller share of demand**, than today's rule on the same 60 futures. If nothing beats today's rule, today's rule ships unchanged. |
| **Measured** | After start-up the catalog, radar, default plan, portfolio and world map answer in **2 to 5 ms**; a new city's first plan takes **under a second**, then under 1 ms. **59 automated tests** run on every push. |
| **Run it locally** | Python 3.10+ and `pip install numpy pandas scipy scikit-learn`, then `python backend/dev_server.py`. Every key is optional ([details ↓](#-run-it)). |
| **Check it's working** | `status.html` runs 7 live checks (catalog, world search, forecast + buy plan, radar, world map, ledger chain, live feeds) and times each one. |
| **Honest limits** | TBO's booking history is not public, so **the booking history is simulated**. Cities, airports, distances and exchange rates are real. Swap `data.history()` for TBO's export and the rest keeps working ([more ↓](#honest-capability-matrix)). |
| **Team** | Table For Two — Aaradhya Jain · Aaditya Kore |

---

## ▶ Try it (no sign-up)

Run it locally (below), open http://localhost:8000 and press **▶ Judges: 1-click demo + 2-minute tour**, or go straight to http://localhost:8000/console.html.

1. Watch the ad (click once for sound), or skip it with Esc, the Skip button or a scroll.
2. Move the mouse across the **Shock Meter** in the hero: the needle is a demand shock from −30% to +30%, and it reads the engine's own stress test.
3. Scroll the six acts: the problem, features, how it works, a **live demo on the real engine**, proof and FAQ.
4. In the command centre, press **+ New plan** and pick one of five: flight seats, hotel rooms, experiences and transfers, several places on one budget, or where to buy this week.
5. Change the risk (careful, balanced, bold), the budget or the weeks: the plan re-solves in milliseconds.
6. Hold **Book whole plan**, then open **Ledger** → **Verify chain** → **Export CSV**.

### The ten modules (keys 1 to 9 and 0)

| Module | What it shows |
|---|---|
| **Overview** | A world map of today's places on every continent, re-scored every day, with movers and a ready brief |
| **Radar** | Every featured place ranked by profit opportunity and risk, with alerts (last year's sell-outs, search surges, cheap buy weeks) |
| **Portfolio** | One ₹ budget split across up to 8 places, products and weeks in a single solve |
| **Flights** | Seat blocks from the best Indian hub (or any origin) to any city |
| **Hotels** | Business, airport and leisure hotel rooms |
| **Experiences** | Experience passes and airport transfers |
| **Orders** | Everything booked, to confirm or cancel |
| **Stress lab** | Drag a demand shock and a price move and re-score the plan on all 60 futures, plus a back-test scorecard on last year's weeks |
| **Ledger** | Double-entry, hash-chained ledger in integer paise: verify, reconcile and export to CSV |
| **Live & alerts** | 7-day weather and exchange rates per city, and alerts by SMS, WhatsApp, email or a signed webhook |

## 🆕 Latest · v22 (judge-ready)

| Change | What it adds | How to see it |
|---|---|---|
| **Spotlight guided tour** | 17 steps; each opens the real module, scrolls to the feature, dims everything else and frames it, with what it does and one thing to try (map, plan set-up, profit vs today's rule, demand band, buy list, flights and experiences, radar, portfolio, orders, 60 futures, stress lab, season proof, ledger, live and alerts, Volt, keyboard). Back / Next / Skip, ← → Esc, phone layout, all 17 languages | 1-click judge demo, or ▶ in the top bar |
| **Judge-first user guide** | In-console guide: a 5-minute path, every module with its key and one thing to try (click a card to jump there), what is real; `guide.html` rewritten to match, with the proof and safety notes | 📖 in the top bar, `/guide.html` |
| **Shortcut panel** | Grouped: open a module, work in a list, find and do, help, with plain descriptions | ⌨ or `?` |
| **Landing polish** | The top bar turns solid past the hero so nothing scrolls under it; the four-city table sits on a solid panel; act headings get a dark halo over the 3D scene | the landing |
| **Judges on one network** | Judge-demo sessions per address raised to 40 an hour | `guard.py` |

## v21

| Change | What it adds | How to see it |
|---|---|---|
| **Proof computed live** | `/api/proof` replays a whole past season (2025–26) window by window. The landing's proof cards, the ad's comparison and the Stress lab's season line all read it; no figure is typed into the page. `frontend/data/proof-goa.json` is the engine's own answer, shown at once while a cold server wakes, and a test fails if it ever disagrees with the engine. | Landing → act 05 · Stress lab |
| **Abuse-proof alerts and codes** | Alerts go only to the signed-in person's own verified contact (sign-in email, or the phone they signed in with), never to an address typed into a request; caps per user, per IP and per day on SMS, email and alerts (HTTP 429); SMS open to +91 numbers only (`SS_SMS_PREFIXES`); ledger writes need a session; the judge demo gets a real short-lived session | `tests/test_abuse_limits.py` |
| **Volt knows the proof** | Ask "which city should I pre-buy this week?" (radar top picks) or "did it beat today's rule last season?" (the four-city replay); a worst-5% that is still a profit reads as one | the Volt robot |
| **Always warm** | A GitHub Actions ping every 10 minutes keeps the free Render service awake, so judges skip the one-minute cold start | `.github/workflows/keepalive.yml` |
| **A repeatable past** | The simulated booking history is drawn once over a fixed span and cut at "today", so the same week has the same numbers every day (it used to re-roll as the date moved); the engine's library versions are pinned, so Render, CI and a laptop give the same answers. | `tests/test_history_stable.py` |
| **Availability floor** | A plan must serve at least the same share of demand as today's rule, so extra profit never comes from turning agents' customers away; when nothing beats today's rule, today's rule (rate-card prices and all) is what ships. | `tests/test_never_worse.py` |
| **Wider band at peaks** | Festival and holiday weeks get a band widened by how much wilder their errors were in the training history; peak-week coverage went from 53–66% to 81–88%. | Stress lab → band coverage |
| **Phones** | Real 375 px layout on the landing and the command centre (no zoomed-out page), a stacked Shock Meter, swipeable module tabs and a two-row top bar. | Any phone |
| **Lighter** | Ad photos as WebP (6.8 MB → 3.6 MB), loaded a few at a time; a link-preview image for WhatsApp and LinkedIn. | First visit |

<details><summary><b>Earlier versions (v10 to v20)</b></summary>

**v18**

| Change | What it adds | How to see it |
|---|---|---|
| **New plan asks first** | **+ New plan** opens a chooser instead of jumping to Flights: flight seats, hotel rooms, experiences and transfers, several places on one budget, or where to buy. Keys 1 to 5 pick, Esc closes, Tab stays inside it, and the right planner opens with its search box ready. It follows the chosen language. | Command centre → **+ New plan** |
| **One scrolling page** | The work area goes up with the page instead of sitting in a fixed box. The top bar stays on top, and the places list and Volt stay beside it on wide screens. The top bar folds its labels into icons before the search box gets squeezed. | Scroll any module |
| **No slow first load** | The engine remembers every plan, replay, frontier, portfolio, what-if and back-test it has worked out (by place, week and settings), saves the default ones, the radar and the catalog to disk for the week, and loads the 171,567-city atlas from a saved copy (0.27 s instead of 2.9 s). Background loading no longer shows up as the engine's time. | Restart the server and open the command centre |
| **Product buttons** | Rounded, sentence case, a lit primary and a quiet secondary, with real hover, pressed and focus states. No dashed borders, offset shadows, shimmer or buttons that drift towards the mouse. | Anywhere |
| **A new ad** | Each photo fills the screen while the camera drifts over it, and the next one opens through a glowing aperture (or a sideways wipe) on the beat. No photo names, credits or links on the page: the licences are in [PHOTO_CREDITS.md](PHOTO_CREDITS.md). | `index.html?ad=1` replays it |
| **The end card plays the whole tour** | Like BriefReady's, the ad's end card is a tour, not just the logo. While STOCKSHOCK writes itself and the bolt strikes, the camera pulls back from the last photo until every photo of the ad sits on one wall, joined by a glowing route in the order you saw them. Then the logo lifts and a small command-centre window walks through the product in six screens: search a place, the weekly forecast with its likely range, 60 futures tested, the plan (buy, lock + live, live only), the Goa replay against today's rule, and the booking sealed in the ledger. The plan's numbers are an example on simulated demand and are labelled so. English and Hindi are written out. | `index.html?ad=1`, the last ~13 s |
| **How it works** | The 3D camera frames the efficient frontier to the left of the act 03 text instead of under it. The guided tour's spotlight follows the page as it scrolls. | Landing → act 03 · ▶ in the top bar |

**v10 to v17**

| Version | Main changes |
|---|---|
| **v17** | The landing's scroll-driven 3D film and the lit wire came back by default, with Three.js loading after the first paint and a half-resolution noise backdrop. The catalog, radar and world map are saved to disk each day, and building all 118 places' booking histories went from 2.2 s to 0.4 s. |
| **v16** | The command centre took BriefReady's layout: a top bar (⌘K command menu, alerts, user guide, guided tour, shortcuts), today's places on the left with a Board view, the modules as tabs in the middle and Volt docked on the right with an activity log. Added the 1-click judge demo, the user guide (`guide.html`), system status (`status.html`) and a service worker for offline use. |
| **v15** | A calmer ad (every photo holds about 2 s, no whip blur), no 3D flash before the ad, and scroll lag cut by drawing the lit wire on a small canvas (raster work while scrolling −74%). Real Google, Microsoft, GitHub and Apple sign-in with your own keys ([docs/SIGNIN_SETUP.md](docs/SIGNIN_SETUP.md)). |
| **v14** | The world map with 118 places on six continents, re-scored daily. A city picked in any search joins the map, radar and catalog. Buy more or less than the plan with − / + / a slider and the P10–P90 band. Server accounts with forgot-password codes and phone sign-in. |
| **v13** | An original soundtrack generated in the browser at 112 BPM (no audio files), a "Tap for sound" chip, and the ad in all 17 languages. |
| **v12** | The ad intro: real Wikimedia Commons photos, one word per cut, and an end card that writes STOCKSHOCK stroke by stroke. |
| **v10** | Faster landing, the sign-in scene (a crate wall that reacts to typing), the first-run tour, the live opportunity map, 17 languages, ledger CSV export. |
</details>

## The problem, in one line

> _"How many rooms should we pre-buy in Goa for the week of 4 January?"_ Too few and you sell out at the peak; too many and the rest go unsold.

Today most teams pre-buy last year's monthly average and hope. STOCKSHOCK treats inventory as an investment: it shows the likely range of demand, tests the plan against many possible futures, and buys only where the expected profit is worth the risk.

## ▶ Run it

Needs **Python 3.10+**.

```bash
git clone https://github.com/Aaru-Jain07/StockShock.git
cd StockShock
pip install numpy pandas scipy scikit-learn
python backend/dev_server.py          # http://localhost:8000  (python backend/dev_server.py 8811 for another port)
```

**Run the tests:** `python -m unittest discover -s tests -v`. 59 checks in about a minute: the API routes (on both the dev server and the FastAPI app Render runs), search ranking, plans (inside the budget, never worse than today's rule in a bad week, same answer twice), the ledger (balanced to 0 paise, tamper detected, idempotent), sign-in and reset codes, and the website (every script parses, every file a page asks for exists, cache versions match, every string translated in all 17 languages with its placeholders). GitHub runs them on every push (`.github/workflows/tests.yml`). Node.js is needed for the website checks; without it they are skipped.

**Measure smoothness:** add `?fps=1` to any page (for example `/?fps=1` or `/console.html?fps=1`) and press **Scroll test** in the box that appears. It reports the average frame rate, the 1% low and long frames on your own machine ([docs/CAPTURE.md](docs/CAPTURE.md)).

`backend/dev_server.py` uses the standard library on top of those four packages, and it is the path we test on. The first start takes a few seconds while the engine warms up; after that, answers come in milliseconds, and a restart reads them back from `backend/var/cache`.

With FastAPI (adds interactive API docs at `/docs`):

```bash
pip install -r requirements.txt
uvicorn app:app --reload
```

**Keys are optional.** Weather (Open-Meteo, then MET Norway, then wttr.in) and exchange rates (open.er-api.com) need no keys. To switch on the rest, put them in a `.env` file (repo root or `backend/`; it is read on start and never committed) or set them as environment variables:

| Variable | Turns on | Without it |
|---|---|---|
| `TWILIO_ACCOUNT_SID` · `TWILIO_AUTH_TOKEN` · `TWILIO_FROM` · `TWILIO_WHATSAPP_FROM` | SMS and WhatsApp alerts | the alert is written to the outbox as `skipped_no_keys` and the screen says so |
| `BREVO_API_KEY` · `EMAIL_FROM` | email alerts and sign-in / password-reset codes over Brevo's HTTPS API (free, 300 a day). **Use this on Render's free plan, which blocks SMTP ports.** `EMAIL_FROM` must be a sender verified in Brevo | same as above |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` `SMTP_FROM` | the same email over SMTP (e.g. a Gmail app password), for local runs or a paid host | same as above |
| `SS_WEBHOOK_URL` · `SS_WEBHOOK_SECRET` | HMAC-signed webhook alerts (https only, private addresses refused) | same as above |
| `SS_ALERT_SMS_TO` · `SS_ALERT_EMAIL_TO` · `SS_ALERT_WHATSAPP_TO` | default alert recipients | you type a recipient in Live & alerts |
| `GOOGLE_CLIENT_ID` (+ `_SECRET`) · `MICROSOFT_…` · `GITHUB_…` · `APPLE_…` | real social sign-in (`python others/setup_signin.py` walks you through it) | each provider opens a sheet that says it is not configured and offers a labelled demo account |
| `SS_AUTH_DEMO_CODES=0` | hides the on-screen demo codes for forgot-password and phone sign-in | codes are shown on screen, labelled as demo codes |
| `STOCKSHOCK_DB` · `STOCKSHOCK_CACHE` | where the SQLite file and the saved answers live | `backend/var/` (the temp folder if the app folder is read-only) |

**Check it:** open `/status.html` or `GET /api/selftest`.

**Deploy:**
- **Render:** copy `others/render.yaml` to the repo root, then **New → Blueprint** on render.com. The free plan sleeps when idle, and the site shows "Waking the server up" while it starts.
- **Docker / Hugging Face Spaces:** `docker build -f others/Dockerfile .` (serves on port 7860).
- **Vercel:** import the repo; Vercel finds the root `app.py` (which loads `backend/main.py`) and `requirements.txt`, and `vercel.json` / `.vercelignore` leave the video, tests and scripts out of the function (about 280 MB of libraries, under Vercel's 500 MB Python limit). Add the same environment variables as on Render, and add `https://<your-project>.vercel.app/api/auth/oauth/google/callback` to the Google client's redirect URIs. Vercel's app folder is read-only, so the database runs from a copy of the sample ledger in `/tmp`: bookings and accounts work, but reset whenever Vercel starts a fresh instance (as they do on Render's free plan after a restart).

## What it does

| | From TBO's problem statement | | Beyond it |
|---|---|---|---|
| 📈 | **Demand forecast** per product and week: likely, low and high (gradient boosting with a calibrated ~80% band), with holidays, festivals, search momentum and cancellations netted out | 🌍 | **Every city on Earth**: 171,567 cities with search by name, old name or airport code; the nearest of 4,010 airports and the best Indian hub are picked for you |
| 🎲 | **60 possible futures** for every plan, drawn from the forecast | 🗺️ | **World map** of 118 places on six continents (Asia 44, Europe 17, Africa 15, North and South America 14 each, Oceania 14), re-scored every day; a city you search anywhere joins it |
| 🧮 | **Optimiser** (HiGHS mixed-integer solver via SciPy): the most expected profit within the budget, with the worst-5% loss (CVaR 95) capped by your risk setting | 🎚️ | **Buy more or less than the plan**: − / + / type-in / slider over the likely band, presets (Plan · Likely · Safe · Today), and a note on sell-out or unsold risk |
| 🛟 | **Safety net**: if a plan would ever do worse than today's rule on the same futures, the engine falls back to today's rule | 💹 | **Dynamic pricing**: a suggested sell price per product and week from price elasticity, and the cheapest week to buy each product |
| ✅ | **BUY, LOCK + LIVE or LIVE ONLY** on every line, each with its reason | 🧪 | **Stress lab**: profit, P5, chance of loss and CVaR 95 under a demand shock and a price move, plus a back-test scorecard (win rate, Sharpe, Sortino, drawdown, band coverage) |
| 💼 | **Portfolio**: one ₹ budget across up to 8 places, products and weeks, with ROI and spend by place and week | 📒 | **Audit ledger**: every order is a hold → commit (or void, or a linked refund) in integer paise with idempotency keys and a SHA-256 hash chain; SQLite triggers refuse illegal changes |
| 📡 | **Opportunity radar** with alerts | 🔔 | **Real-world alerts**: SMS, WhatsApp, email and signed webhooks through an outbox with retries |
| 🔁 | **Proof on every plan**: the same weeks a year earlier, scored on what sold, against today's rule | 🌦️ | **Live data**: 7-day weather (Open-Meteo, falling back to MET Norway and then wttr.in when a provider refuses the server, as Open-Meteo does on Render) and exchange rates (open.er-api.com), cached, with a clear "unavailable" state offline |
| | | 🤖 | **Volt**, the robot co-pilot: text or voice in 17 languages, replies in the script you wrote in, and answers only with engine numbers |
| | | 🈯 | **17 languages** (13 Indian, plus Spanish, French, Arabic and Japanese); Urdu and Arabic mirror right to left |
| | | 🔐 | **Accounts**: email and password (PBKDF2, 200k rounds), forgot-password codes, phone sign-in, Google, Microsoft, GitHub and Apple |
| | | 🎬 | **The landing**: a ~37 s camera-tour ad that ends on a walkthrough of the product with an original procedural soundtrack → the hero with the Shock Meter → a scroll-driven 3D film through six acts, with a light page for slow machines (`?lite=1`, reduced motion or data saver) |

## ⏱️ Judge's 5-minute tour

1. **0:00** — `python backend/dev_server.py`, open http://localhost:8000. The ad plays (click once for sound): ten real photos, one word each, then STOCKSHOCK writes itself and a bolt strikes it.
2. **0:40** — Move the mouse across the **Shock Meter**, then scroll to **act 04 · Live demo** and pick a city: the real engine plans it in front of you.
3. **1:20** — Press **▶ Judges: 1-click demo + 2-minute tour**. The tour walks the places list, the modules, Volt and the guide.
4. **2:00** — **+ New plan → Hotel rooms**, search any city (try a small one) and switch between careful, balanced and bold. Every line says BUY, LOCK + LIVE or LIVE ONLY, and why.
5. **2:50** — Hold **Book whole plan**, then **Ledger** (key 9) → **Verify chain** → **Export CSV**. The sum of all entries is 0 paise.
6. **3:30** — **Stress lab** (key 8): drag the demand shock to −20% and read the profit distribution and the back-test scorecard.
7. **4:10** — Ask Volt in Hindi or Bengali, or press the mic: it answers in the same language, with engine numbers.
8. **4:40** — Switch the language to **اردو**: the page mirrors right to left. Open **Portfolio** (key 3) for one budget across several places.

> 📖 Every module is explained in the app's **User guide** (`guide.html`, the book button in the top bar).

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    A[Ad intro\nlens camera tour + WebAudio score] --> L[Landing\nShock Meter + 3D scroll film + live demo]
    L --> S[Sign-in scene\ncrate wall reacts to typing]
    S -->|new account or 1-click demo| T[Guided tour]
    S -->|returning| C
    T --> C[Command centre\n10 modules + New plan chooser]
    C --> V[Volt\nvoice + text · 17 languages]
  end
  subgraph Server["Python server (dev_server.py or FastAPI)"]
    API[/JSON API/] --> MEMO[(Answer memory\n+ weekly disk snapshots)]
    MEMO --> F[Forecast\ngradient boosting · ~80% band]
    F --> SC[60 futures] --> O[HiGHS optimiser\nCVaR 95 cap] --> K[Safety net vs today's rule]
    API --> W[World atlas\n171,567 cities · 4,010 airports]
    API --> LED[(SQLite\nledger + outbox)]
    LED --> OUT[SMS · WhatsApp · email · webhook]
    API --> LIVE[Open-Meteo · exchange rates]
    API --> AUTH[Accounts\nPBKDF2 · codes · OAuth]
  end
  C <--> API
  V --> API
```

```mermaid
sequenceDiagram
  participant U as Planner
  participant S as STOCKSHOCK
  participant E as Engine
  U->>S: New plan → hotel rooms in Goa, balanced risk, ₹ budget
  S->>E: forecast each product and week
  E->>E: 60 futures → optimiser (CVaR 95 cap) → safety net
  E-->>S: BUY / LOCK + LIVE / LIVE ONLY with reasons
  S-->>U: plan, P10–P90 band, last-year replay vs today's rule
  U->>S: adjust quantities · hold to book
  S->>E: ledger hold → commit (integer paise, hash chain)
  E-->>U: alert by SMS / WhatsApp / email / webhook
```

<details><summary><b>Project layout</b></summary>

```
app.py               entry point for Vercel / uvicorn (loads backend/main.py)
requirements.txt     Python dependencies
backend/
  dev_server.py      standard-library server (the tested path)
  main.py            FastAPI server
  stockshock/        api_core (routes, answer memory, snapshots) · service (plan, replay, frontier, portfolio, radar)
                     forecast · optimize · data (simulated history) · catalog · world · atlas · extras (what-if, back-test)
                     ledger · store (SQLite) · notify (outbox) · live (weather, FX) · auth · geo/ (cities, airports, countries)
  var/               SQLite file and saved answers (cache is not committed)
frontend/
  index.html         landing: lens.js (ad) · ad-sound.js (score) · landing.js (3D film) · meter.js (Shock Meter)
  signin.html        sign-in scene: signin.js
  console.html       command centre: app.js · shell.js (layout, New plan) · console-v9.js (lab, ledger, live)
                     ovmap.js (world map) · volt.js · tour.js · polish.js (keys, ⌘K)
  guide.html · status.html · credits.html (photo credits) · sw.js (offline) · fps.js (?fps=1 frame-rate meter)
  i18n*.js (17 languages) · i18n/ (language packs loaded on demand) · v18.css · vendor/ (Three.js r160)
tests/               test_engine.py (API, plans, ledger, sign-in) · test_site.py (scripts, files, cache, translations)
docs/                demo.gif · endcard.svg · hero.svg · screens/ · SIGNIN_SETUP.md · CAPTURE.md
others/              render.yaml · Dockerfile · build_world.py · build_landmask.py · fetch_reel_photos.py · setup_signin.py
                     make_readme_media.py (rebuilds the README tour from your own screenshots)
PHOTO_CREDITS.md     licences and sources of the ad's photos
```
</details>

<details><summary><b>API</b></summary>

| Method | Path | What it returns |
|---|---|---|
| GET | `/api/catalog` | featured places, season types, Indian hubs |
| GET | `/api/search?q=kyoto` | any city (or airport code), ranked by size |
| GET | `/api/nearest?lat=46&lon=7.7` · `/api/city?id=…` | the nearest city · a place's profile |
| GET/POST | `/api/plan?dest=goa&risk=balanced&kinds=hotel` | forecast, buy plan, KPIs and last-year replay (`budget_inr`, `weeks`, `origin` optional) |
| GET | `/api/replay` · `/api/frontier` | last year's proof · best expected profit at each risk level |
| GET | `/api/portfolio?ids=goa,dubai&budget_inr=30000000` | one ₹ budget across several places |
| GET | `/api/radar` · `/api/atlas` | places ranked by opportunity · today's world map |
| GET | `/api/whatif?dest=goa&shock=-20&price=5` · `/api/backtest` | the plan under a shock · last year week by week |
| GET | `/api/live?lat=15.3&lon=74.1&cc=IN` | 7-day weather and FX, or a clear `unavailable` |
| GET/POST | `/api/ledger` · `verify` · `hold` · `commit` · `cancel` · `reconcile` | the order lifecycle (idempotent) |
| POST | `/api/notify` · GET `/api/notify/status` | queue an alert · outbox and configured channels |
| GET | `/api/health` · `/api/selftest` · `/api/metrics` | health · 7 timed checks · metric definitions |
</details>

<details><summary><b>Screens</b> (v18, captured on the live site)</summary>

| | |
|---|---|
| ![Ad intro](docs/screens/01-ad-intro.jpg) | ![Ad end card: the guided tour](docs/screens/02-ad-endcard-tour.jpg) |
| ![Landing](docs/screens/03-landing-hero.jpg) | ![Live demo on the landing](docs/screens/04-live-demo.jpg) |
| ![Landing globe: the 2D fallback, captured without a graphics card](docs/screens/05-landing-globe.jpg) | ![Sign-in](docs/screens/06-signin.jpg) |
| ![First-run tour](docs/screens/07-first-run-tour.jpg) | ![Command centre](docs/screens/08-command-centre.jpg) |
| ![Radar](docs/screens/09-radar.jpg) | ![Board](docs/screens/10-board.jpg) |
| ![New plan](docs/screens/11-new-plan.jpg) | ![Flights plan](docs/screens/12-flights-plan.jpg) |
| ![Flights: where the budget goes](docs/screens/13-flights-budget.jpg) | ![Flights forecast](docs/screens/14-flights-forecast.jpg) |
| ![Portfolio](docs/screens/15-portfolio.jpg) | ![Orders](docs/screens/16-orders.jpg) |
| ![Stress lab](docs/screens/17-stress-lab.jpg) | ![Ledger](docs/screens/18-ledger.jpg) |
| ![Live weather, FX and alerts](docs/screens/19-live-alerts.jpg) |   |

The ad's end card, drawn as a vector:

<img src="docs/endcard.svg" alt="STOCKSHOCK: the bolt draws itself, STOCKSHOCK writes itself, lightning strikes it, then Inventory, invested." width="70%">
</details>

## Responsible design

- **Code decides, never a guess.** Every number on screen comes from the engine. Volt calls the engine and fills a template, so it cannot invent a figure.
- **Simulated data is labelled.** The booking history is simulated because TBO's is not public, and the self-test, the back-test and the landing say so.
- **Risk you can see.** Every plan shows the low-to-high band, the worst-5% loss and a comparison with today's rule, and the safety net never lets a plan do worse than today's rule on the same futures.
- **Deliberate actions.** Bulk bookings need a hold to confirm; the ledger refuses illegal state changes and edits to entries.
- **Abuse limits.** Alerts reach only the signed-in person's own verified contact; SMS, email and alerts have per-user, per-IP and daily caps; SMS is limited to +91 numbers; ledger writes require a session. Nobody can use the site to spam people or run up an SMS bill.
- **Privacy and security.** Passwords are PBKDF2-SHA256 (200k rounds, per-user salt) and compared in constant time; session tokens and codes are stored only as hashes; codes are single use, expire in 10 minutes and are rate-limited. Keys stay on the server. Webhooks are https only and private addresses are refused. The ledger CSV is safe against spreadsheet formulas.
- **Accessibility.** Keyboard-first (1 to 9 and 0, ⌘K, ?, Esc), labelled controls, reduced motion turns off the ad and calms every animation, at most one flash per second, right to left for Urdu and Arabic.

## Honest capability matrix

| Capability | Status |
|---|---|
| Forecast, 60 futures, optimiser, safety net, replay, frontier, portfolio, radar, what-if, back-test | ✅ works offline · checked on the running engine |
| Ledger (balanced to 0 paise, hash chain, illegal changes refused) | ✅ verified · `Verify chain` and `/api/selftest` |
| Booking history | ⚠️ **simulated**: TBO's real history is not public. Cities, airports, distances and FX are real. It is drawn once over a fixed span, so a past week never changes |
| Proof figures | ✅ computed by the engine (`/api/proof`, the 2025–26 season); the landing shows the engine's saved answer at once and a test checks it matches |
| Speed | ✅ 2 to 5 ms per answer after start-up · under a second for a new city's first plan · a cold start without saved answers takes a few seconds to warm |
| Live weather and FX | ✅ with internet · ⚠️ shows "unavailable" offline |
| SMS, WhatsApp, email, webhook alerts | ✅ code path complete · live on Render with Twilio (SMS, WhatsApp) and Brevo (email over HTTPS, since Render's free plan blocks SMTP); without keys, `skipped_no_keys` |
| Social and phone sign-in | ✅ Google sign-in and phone codes live on Render · Microsoft, GitHub and Apple implemented, shown once their keys are added; without keys, labelled demo codes and a "not configured" sheet |
| Translation | ✅ every on-screen string in all 17 languages, checked by the tests (the 15 packs beyond English and Hindi load only when chosen) · ⚠️ written by the team's assistant, native review recommended |
| WebGL off, or the API down | ✅ the page stays usable; the landing demo falls back to a labelled simulation |
| FastAPI entry point (`uvicorn app:app`) | ✅ deployed on Render and tested by CI (every route, the status checks, the 404 page) · `backend/dev_server.py` shares the same request handler |
| Browser testing | ✅ every page and city picker checked in a cloud browser · ✅ built-in frame-rate meter (`?fps=1`, Scroll test) · ⚠️ that cloud browser has no graphics card, so the 3D film's frame rate still needs one run on a real laptop ([docs/CAPTURE.md](docs/CAPTURE.md)) |
| Automated tests | ✅ 59 tests in `tests/` (engine, never-worse safety net, abuse limits, repeatable history, proof snapshot, ledger, sign-in, Brevo email, FastAPI routes, read-only deploys, website files, translations), run by GitHub on every push · `/api/selftest` runs 7 timed checks on the live engine |
| Photos | ✅ Wikimedia Commons photos plus one team photo · credited on the site's **Photo credits** page (`credits.html`, linked from every footer) and in [PHOTO_CREDITS.md](PHOTO_CREDITS.md) |
| README tour | ✅ cut from the pitch video (`docs/pitch.mp4`) · ⚠️ its landing frames were captured without a graphics card, so they show the 2D fallback · [docs/CAPTURE.md](docs/CAPTURE.md) recaptures them in 3D |

## Tech & licences

Python · NumPy · pandas · scikit-learn (HistGradientBoosting) · SciPy (HiGHS) · SQLite · FastAPI (optional) · Vanilla JS · Three.js r160 (MIT, vendored) · CSS 3D · WebAudio (no audio files) · Web Speech API · Fonts: Space Grotesk, IBM Plex Mono, Noto (OFL) · Geo data: GeoNames (CC BY 4.0), Natural Earth (public domain), OurAirports (public domain) · Photos: Wikimedia Commons, licences in [PHOTO_CREDITS.md](PHOTO_CREDITS.md) · Live data: Open-Meteo, MET Norway, wttr.in, open.er-api.com.

**AI disclosure:** built with significant help from Claude (Anthropic); the generated code was reviewed, run and tested by the team. Free APIs and open-source pieces are listed above.

## Roadmap

**Next (0–3 months, the pilot):** read TBO's real booking export in place of the simulated history (`stockshock/data.py:history()`) · the 3D film's frame rate measured on a real laptop and the README tour recaptured in 3D ([docs/CAPTURE.md](docs/CAPTURE.md)) · native-speaker review of the translations.

**Then (3–9 months):** live supplier prices in place of the modelled buy-price index · per-agency risk limits and approval before a bulk booking · alerts when a booked week's forecast moves outside its band.

**Later (9–18 months):** a TBO API connection that books the plan directly · a shared view for supplier and agency · the same engine for other perishable stock, such as event tickets and car rentals.

## 🎬 Submission

| | |
|---|---|
| **Video pitch (3 min 58 s)** | [docs/pitch.mp4](docs/pitch.mp4): the problem, how the engine decides, the proof, every module of the command centre, trust and what's next |
| **10-slide deck** | https://claude.ai/artifact/XiFc88udHWTmvLxPwU6eF7 · problem · solution · alignment with TBO's objectives · engine · proof · product · use cases and future plans · trust · what's next and team |
| **Solution document** | https://claude.ai/artifact/QUQe5x8WrmYRMNfDEwZKu9 · every feature module by module, architecture and API, proof and honest limits, security, how to try it, use cases, future plans and team |
| **Live site** | https://stockshock.onrender.com · status checks at [/status.html](https://stockshock.onrender.com/status.html) |
| **Code** | this repository · `python -m unittest discover -s tests -v` |

### What changed for submission

- **Email on Render:** codes and alerts go over Brevo's HTTPS API (`BREVO_API_KEY` + `EMAIL_FROM`), because Render's free plan blocks SMTP ports. SMTP still works for local runs.
- **Status page on Render:** every engine route now reaches the engine on the FastAPI app too, so `/status.html` shows all 7 checks live (it showed "0 checks" before).
- **A real 404 page** for mistyped addresses, and no more 404 noise in the browser console on a fresh clone.
- **Repo tidy:** no Python cache or SQLite side files in git; 59 tests run on every push.
- **Proof you can check:** the season figures are computed by the engine (`/api/proof`), the past no longer changes from day to day, a plan never serves a smaller share of demand than today's rule, and the band is wider in festival weeks.
- **Phones and speed:** real phone layouts, WebP photos loaded a few at a time, and a link-preview image.

## Team

| | GitHub |
|---|---|
| **Aaradhya Jain** | [github.com/Aaru-Jain07](https://github.com/Aaru-Jain07) |
| **Aaditya Kore** | [github.com/aadityambk-del](https://github.com/aadityambk-del) |

Dwarkadas J. Sanghvi College of Engineering, Mumbai · Team **Table For Two**

<div align="center"><sub>Made with ⚡ by <b>Table For Two</b> — Aaradhya Jain · Aaditya Kore</sub></div>
