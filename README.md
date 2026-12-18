<div align="center">

<img src="docs/hero.svg" alt="STOCKSHOCK — inventory, invested" width="100%">

**Forecast travel demand · simulate 60 futures · invest the pre-buy budget like a risk-managed portfolio · book it · prove it.**

![VoyageHack](https://img.shields.io/badge/VoyageHack-4.0-ffd21f?style=for-the-badge&labelColor=07060f)
![Track](https://img.shields.io/badge/TBO-Inventory%20Optimisation-ff3d81?style=for-the-badge&labelColor=07060f)
![Python](https://img.shields.io/badge/Python-3.10%2B-2ee6f0?style=for-the-badge&labelColor=07060f&logo=python&logoColor=2ee6f0)
![Three.js](https://img.shields.io/badge/Three.js-r160%20vendored-9d7bff?style=for-the-badge&labelColor=07060f&logo=threedotjs&logoColor=9d7bff)
![Languages](https://img.shields.io/badge/languages-17%20(13%20Indian)-3ee8a4?style=for-the-badge&labelColor=07060f)

**Team Table For Two** · Aaradhya Jain & Aaditya Kore

</div>

---

## ⚡ The 5-minute judge's tour

| # | Do this | What you'll see |
|---|---|---|
| 0 | Short on time? Press **Judges: 1-click demo** on the landing | An on-device demo account and the guided tour of the command centre |
| 1 | Open `http://localhost:8000` and move the mouse left/right | The **Shock Meter** swings demand −30…+30% and reads the engine's own stress test |
| 2 | Scroll the acts, switch the language to தமிழ் or اردو | A 3D camera flies through 7 acts; every page re-renders live, Urdu mirrors right-to-left |
| 3 | Click **Sign in → Create account** and type | A wall of stock crates ripples with every keystroke, the 3D bolt charges, the 👁 eye reveals the password |
| 4 | Land in the command centre | A one-time **first-run tour** (new accounts only), then the **live opportunity map** |
| 5 | Ask Volt "গোয়া হোটেল সতর্ক" or press the mic | Volt answers in Bengali with engine numbers, never invented ones |
| 6 | Hotels → hold **Book whole plan** → Ledger → **Verify chain** → **Export CSV** | Double-entry, hash-chained, reconciled, exportable |
| 7 | Stress lab: drag the shock slider | Profit distribution over 60 futures + last-year back-test scorecard |

<p align="center">
  <img src="docs/screens/signin.jpg" width="49%" alt="Sign-in scene">
  <img src="docs/screens/overview.jpg" width="49%" alt="Live opportunity map">
  <img src="docs/screens/volt-bengali.jpg" width="49%" alt="Volt answering in Bengali">
  <img src="docs/screens/tour.jpg" width="49%" alt="First-run tour">
</p>

## 🧭 How it fits together

```mermaid
flowchart LR
  A[Landing · 7 acts<br/>Shock Meter · live demo] --> B[Sign-in scene<br/>crate wall · 3D bolt]
  B -->|new account| T[First-run tour]
  B -->|returning| C
  T --> C[Command centre]
  C --> V[Volt robot<br/>voice + text · 17 languages]
  C --> P[Plan modules<br/>Flights · Hotels · Experiences]
  C --> L[Stress lab · Radar · Portfolio]
  C --> G[Ledger · Live & alerts]
  subgraph Engine [Python engine]
    F[Forecast<br/>gradient boosting P10–P90] --> S[60 scenarios] --> O[HiGHS LP<br/>CVaR95 cap] --> K[Safety net vs today's rule]
  end
  V & P & L --> Engine
  G --> DB[(SQLite<br/>ledger + outbox)]
  G --> X[Open-Meteo · FX<br/>Twilio · SMTP · webhook]
```

## 🛠 v18 · real buttons, a new ad, a command centre that scrolls, and no slow first load

- **New plan asks first.** It opens a chooser (flight seats, hotel rooms, experiences and transfers, several places on one budget, or find where to buy); keys 1 to 5 pick, Esc closes, and the right planner opens with its search box focused.
- **The command centre scrolls as one page.** The work area is no longer a fixed box: it goes up with the page, while the top bar stays on top and the places list and Volt stay beside it. The top bar folds its labels into icons before the search box gets squeezed, and the engine time and clock never wrap.
- **The "engine · 5417 ms" reading is gone.** The boot loads the default plans quietly in the background, so their time no longer shows as the engine's. The engine also remembers every plan, replay, frontier, portfolio and what-if it has worked out (by place, week and settings), saves the default ones, the radar and the catalog to disk for the week, and loads the 171,567-city atlas from a saved copy (0.27 s instead of 2.9 s). After the start-up warm-up every one of these answers in a few milliseconds.
- **Buttons look like product buttons**: rounded, sentence case, a lit yellow primary and a quiet secondary, real hover, pressed and focus states. No dashed borders, offset shadows, shimmer or buttons drifting towards the mouse.
- **The ad is a lens tour now**, not a photo ring: each photo fills the screen while the camera drifts over it, and the next one opens through a glowing aperture (or a sideways wipe), on the beat. The page shows no photo names, credits or links; the licences are in `PHOTO_CREDITS.md`.
- **How it works (act 03)**: the camera now frames the efficient frontier to the left of the text, where it used to sit underneath it.

## 🎥 v17 · the 3D scroll film is back, lighter, and the command centre answers in under a second

- **The landing's scroll-driven 3D film and the lit wire are back by default.** Three.js now loads after the first paint (the hero and the photo ring show first), the shaders compile while the ad still covers the screen, the noise backdrop runs 3 layers instead of 4 at half resolution, and on a slow machine the film settles at a steady 30 fps instead of a ragged 40. It pauses when the tab is hidden. `?lite=1`, *reduce motion* or a data-saver connection keep the light gradient page with nothing rendering per frame.
- **Every command-centre screen shows data in under a second, also right after a restart.** The catalog, the radar and the world map are saved to disk the first time each day (`backend/var/cache`, or the temp folder where the app folder is read-only), so a restarted server answers them in under 10 ms. The engine work itself is faster: building all 118 places' booking histories went from 2.2 s to 0.4 s, and the radar and the world map now share one ranking, so a cold radar went from ~3 s to ~1 s and a cold world map from ~2.7 s to ~0.3 s. The Overview map paints from the browser's copy of today's map at once, and the service worker shows today's last answer after 0.9 s if the server is still waking up.

## 🧩 v16 · the BriefReady way: one flow for the landing, sign-in, command centre and ad

- **Command centre, BriefReady layout**: a top bar (back, ⌘K command menu, engine speed, clock, language, sound, 🔔 alerts, 📖 user guide, ▶ guided tour, ⌨ shortcuts, account) · on the left **today's places**, best opportunity first, with a filter, **+ New plan** and a **▦ Board** of every place as cards · in the middle the ten modules as **tabs** (keys 1–9, 0) · on the right **Volt docked as the assistant thread** with an **activity log** under it · a shortcuts footer. On a narrow screen Volt and the places list slide in.
- **Data in under a second**: the server warms the forecasts, the radar and the world atlas when it starts (the atlas went from ~3.5 s cold to ~5 ms). The browser keeps read-only engine answers for 10 minutes (same day only), so a reload paints at once while a fresh copy loads quietly, and a **service worker** keeps the pages and the last answers for offline use.
- **The ad is BriefReady's photo ring**: the photos stand in a CSS-3D ring and the camera tours it, with a lightning strike on the bolt cuts and the same procedural soundtrack, then the ring keeps turning slowly behind the hero with today's engine captions. No WebGL, so it runs on any laptop. The old WebGL film is still there with `?film=1`.
- **Lighter landing**: Three.js is no longer loaded by default, the scroll-linked wire is off, fonts are down to two families (the Indian script fonts load only when that language is picked), and the ring loop is capped at 30 fps and pauses off-screen.
- **Judges get in with one click**: *Judges: 1-click demo + 2-minute tour* on the landing (`signin.html?demo=1`) opens an on-device demo account and starts the 8-step guided tour, which now also shows the places list, the command menu, Volt's panel and the guide.
- **User guide** (`guide.html`) and **System status** (`status.html`, which runs `/api/selftest`: catalog, world search, forecast + buy plan, radar, atlas, ledger chain and live feeds, each timed).

## 🎞 v15 · a calmer, longer ad and a smoother landing

- **Ad ≈ 26 s, every photo ≈ 2 s**: a ~1 s camera **glide** or **dolly push** brings each photo in, then it holds with a gentle drift (no whip blur, no fast zoom away). Words land sharp, stay sharp and leave with a quick slide (never a blur), and the next word waits until the last one has gone. The landing's photo loop glides every 5.6 s.
- **No 3D flash before the ad**: the reel's dark stage is up from the very first paint.
- **Scroll lag**: the lit circuit wire was a page-tall SVG whose dash animation repainted the whole page area every frame, and its spinning pads repainted the page even at rest. It is now drawn on a small viewport canvas (raster work while scrolling −74%), the pads are static, fixed overlays are their own layers, and the 3D drops to ~0.65× resolution while you scroll.
- **Sign-in**: *Forgot password?* sits on the password label row, flush right (mirrors for Urdu/Arabic). Real **Google / Microsoft / GitHub / Apple** sign-in turns on with your own keys: `python others/setup_signin.py`, step by step in [docs/SIGNIN_SETUP.md](docs/SIGNIN_SETUP.md). Buttons show **LIVE** once configured. Apple's form-post callback and its signed client secret (from your `.p8` key) are handled; the OAuth code flow was tested end to end against a stand-in identity provider.

## 🌍 v14 · world atlas, real sign-in, your own quantities

| | What changed |
|---|---|
| **Opportunity map** | 12+ cities on **every continent** (120+ in total, Asia 44 · Europe 17 · Africa 15 · N/S America 14 each · Oceania 14), continent filter, re-scored **every day**: the weekly radar × today's buy-price index per city and product (× the live INR exchange-rate move when the FX feed is reachable). "Cheaper today" movers, "add any place" search. |
| **Searched places everywhere** | A city you pick in any search (Flights, Hotels, Experiences, Lab, Live, ⌘K palette, Volt, the landing demo) is remembered in SQLite and joins the map, the radar and the catalog every module reads. Dashed ring = searched by you. |
| **Buy more or less** | Every plan line has − / + / type-in / slider with the likely band (P10–P90) and the plan marked, presets *Plan · Likely · Safe · Today*, and a live note: inside the range, above the 1-in-10 high (unsold risk) or below the low (sell-out risk). The order keeps both your quantity and the plan's. Portfolio lines too. |
| **Sign-in** | Accounts now live on the server (`auth.py`: PBKDF2 200k, hashed session tokens). **Forgot password** (6-digit code, 10 min, single use, 5 tries, rate-limited), **phone sign-in** by SMS code, **Google / Microsoft / GitHub / Apple** (Google Identity Services button with `GOOGLE_CLIENT_ID`, OAuth code flow with ID + secret). No keys → codes are shown on screen labelled *demo*, providers offer a labelled on-device demo account. Offline → email sign-in falls back to the browser. |
| **Photos** | Your Dubai photo (`frontend/reel/dubai.jpg`) replaces the Commons one in the ad and the site. The site's photo loop is experiences only (balloon flight, Cappadocia, reef dive, stays, flights); lightning stays in the ad. |
| **Thunder** | The shock sound is a physical model of a close strike: an N-wave crack, a ~150 ms tearing rip, then a dark rolling rumble (centroid ~2 kHz → ~150 Hz), plus an electric arc buzz. Drop a real recording at `frontend/reel/thunder.ogg` (the photo downloader fetches one from Commons) and the ad uses it instead. Preview: `stockshock_thunder_preview.wav`. |
| **Scroll lag** | The shader backdrop renders at half resolution and is upscaled (it was ~60% of every frame); resolution never changes mid-scroll; DPR capped at 1.25; cloud noise 4 → 3 octaves. Software-rendered test: 11.7 → 26.7 fps while scrolling, long tasks 138 → 3. |

## 🔊 v13 · the ad gets a soundtrack and 17 languages

- **An original soundtrack, generated live in the browser (no audio files, no licences),** locked to the cut grid at 112 BPM. A pumping sub drone ducks under every kick, with off-beat hats and a noise riser that climbs to the end card. Every cut has its own hit: a bolt gets a sub boom + electric crackle + falling zap, a whip gets a stereo whoosh, a punch gets a chest thump. The end card gets the classic trailer **drop**: half a beat of silence, an impact with a long reverb tail, a lightning strike when the name is hit, and a bright bell chord while STOCKSHOCK writes itself. Then it fades out under the hero.
- **The ad starts silently and plays on.** A pulsing **"Tap for sound"** chip appears, and the first click or key brings the score in **in sync** with the picture. If the visitor already clicked, it plays with sound straight away. Clicks no longer skip; **Esc**, the Skip button or scrolling do. It respects the site's sound on/off setting.
- **Multilingual ad:** a language switch sits on the ad itself, and every cut word, the stat slam, the skip and the sound chip change live in all **17 languages** (13 Indian). Long words shrink to fit one line.
- **More cinema:** letterbox bars that open when the hero arrives, animated film grain, and words that slam in word by word with an RGB-split glitch (last word in volt). Before the end card comes a **stat slam** of real engine numbers counted up on the beat (1,71,567 cities · 60 futures · <1 s to plan).

## 🎬 v12 · the Ad edition

The top of the landing is a **15-second ad** built with the `camera-tour` skill, then the same site as before:

- **The ad:** 12 fast cuts (about one per second) over **13 high-resolution real-world photos** from Wikimedia Commons. Photos load at up to 2560 px and are decoded before they appear, so cuts never stutter. Each cut carries one punchy word: *Demand · Takes off · Boards fill · Seats vanish · Rooms sell out · Prices spike · Shock. · Too few? · Too many? · Stop guessing · Start investing*.
- **Three cut styles** keep the rhythm: a lightning bolt that tears the next photo open along its exact path, a fast whip-pan, and a zoom punch. Every photo also slowly zooms and pans.
- **The end card writes STOCKSHOCK stroke by stroke.** The bolt draws itself, a lightning strike hits the word, SHOCK fills with the volt→pink→cyan gradient, then "Inventory, invested." rises in. The hero copy, nav and Shock Meter then animate in.
- **Built as data, the camera-tour way:** every shot is an absolute start state and end state with a duration and a cut style. One easing function plays every move, so the tour is repeatable and frame-exact.
- **Plays once per tab.** Any click, key or scroll skips it; reopen with `?ad=1`. Afterwards the photos keep cycling behind the hero, each tagged with a live radar caption for that city.
- **No lag on scroll:** the 3D film is compiled and drawn once while the ad covers the screen, so revealing it has no hitch. The reel freezes the moment you scroll away, giving all the GPU to the film, and while the reel fully covers the screen the film doesn't render at all. Measured on software rendering: **~52 fps during the ad**.
- **Safety:** at most one flash per second (WCAG 2.3.1). With reduced motion turned on in the device settings there's no ad and no flash, just the hero over slow crossfades.
- **Offline:** `python others/fetch_reel_photos.py` saves all 13 photos and a `CREDITS.md`. Every photo is credited in `PHOTO_CREDITS.md` (from v18 the page shows no photo names or links).

<p align="center"><img src="docs/screens/ad-endcard.jpg" width="70%" alt="The ad's end card"></p>

## ✨ What's new in v10

| Area | Change |
|---|---|
| **Speed** | Removed full-screen `backdrop-filter` blurs and blend-mode overlays (they re-blurred the WebGL canvas every frame), cached all layout reads (magnets, act positions, the wire), raycast only on pointer move, gated the meter/robot loops, capped resolution at 1.5× with an **adaptive-resolution governor** that steps down when frames run slow. Measured on software rendering: **10.8 → 18.3 fps, worst frame 150 → 83 ms** |
| **Cursor** | The reticle is now a top-level element with the highest z-index on every page: it no longer disappears on the sign-in page or under the Volt chat |
| **Sign-in** | A full scene: instanced crate wall that leans toward the cursor and ripples on every keystroke, sorts into rows when the email is valid, fills with password strength, flashes red on a wrong password; an extruded 3D STOCKSHOCK bolt with an arc that jumps to the cursor; live radar tapes. **Show-password eye**, caps-lock warning, strength label |
| **First-run tour** | 5 narrated steps with a spotlight on the real UI, Next / Skip / ← →, shown once only for freshly created accounts; replay from Volt's **Tour** button |
| **Overview** | The small globe is replaced by a **live opportunity map**: Natural-Earth dot-matrix world, every radar pick sized by score and coloured by product, supply arcs from Indian hubs, a scan line that pings each pick, hover evidence, click to plan, ranked list and a copyable **today's brief** written only from engine numbers |
| **Languages** | Now 17: English, हिन्दी, বাংলা, తెలుగు, मराठी, தமிழ், ગુજરાતી, اردو (RTL), ಕನ್ನಡ, ଓଡ଼ିଆ, മലയാളം, ਪੰਜਾਬੀ, অসমীয়া + Español, Français, العربية, 日本語. Matching Noto fonts per script; Volt detects the script you write in and replies in it; voice follows the selector |
| **Ledger** | One-click CSV export (spreadsheet-formula safe) |

<details>
<summary><b>🌐 Translation coverage (honest)</b></summary>

Core UI (nav, hero, sign-in, every module name, Volt's replies, the tour) is translated for all 13 Indian languages. Long-form landing copy (feature and FAQ bodies) is translated in Hindi, Spanish, French, Arabic and Japanese, and **falls back to English per string** in the other Indian languages. Translations were written by the team's assistant, not native reviewers: please have native speakers review Odia, Assamese and Punjabi first.
</details>

<details>
<summary><b>✅ What is proven vs. not proven yet</b></summary>

| Claim | Status |
|---|---|
| Plans, stress test, what-if, back-test, ledger and outbox run on the real engine | ✅ tested end-to-end in a headless browser |
| Ledger is balanced (Σ = 0 paise), hash-chained, rejects illegal transitions in the database | ✅ verified |
| Works with WebGL off, with the API down (labelled simulation) | ✅ verified |
| SMS / WhatsApp / email delivery | ⚠️ code path complete; needs your Twilio/SMTP keys to send for real |
| Live weather and FX | ⚠️ needs internet (shows "unavailable" offline) |
| Booking history | ⚠️ simulated: TBO's real history is not public |
| FastAPI entry point (`uvicorn app:app`) | ⚠️ not run in our sandbox; `backend/dev_server.py` is the tested path |
</details>

---

## Original feature list

STOCKSHOCK forecasts travel demand and invests a pre-buy budget across hotels, flights, transfers and activities
like a risk-managed portfolio. This repo is the full web app: a REST API plus an animated website.

- **Command centre**: a landing page with a draggable globe, then a console with separate Flights (any origin → any destination), Hotels (business / airport / leisure), Experiences and Orders modules
- **Fast**: one forecast per city window, cached; risk, budget and module switches re-solve in ~0.1 s
- **Every city on Earth**: 171,567 cities (GeoNames + Natural Earth) with instant search by name, old name or airport code
- **No airport codes**: the nearest scheduled airport (4,010 from OurAirports) and the best Indian hub are picked automatically
- **Per-city profile**: season pattern from climate/region, business vs leisure mix from population and capital status, price level by country
- **Five products per city**: business hotel, airport hotel, leisure hotel/resort, hub→airport flight block (fare from distance), experience pass
- Low / likely / high demand forecast per product and week (gradient-boosted quantile models); business demand dips in holiday weeks, leisure peaks
- **Risk appetite that really changes the plan**: careful / balanced / bold compared side by side on every request
- Buy plan from an optimiser that tests 60 demand scenarios: max profit within budget, capped worst-5% loss
- BUY / WAIT / SKIP per line with the reason, and one-click booking into an Orders desk (confirm / cancel)
- Proof on every request: the same weeks replayed one year earlier against today's rule
- Risk-return curve ("inventory as an investment portfolio")

**New in v4 (covers every objective in TBO's brief, plus more)**
- **Portfolio optimiser**: one maximum budget in ₹ split across up to 8 destinations, products and weeks in a single solve, with ROI, spend by destination and by week, and a one-click "book whole portfolio"
- **Opportunity radar**: every featured destination ranked by profit opportunity and risk, with live alerts (sell-outs last year, search surges, cheap buy weeks)
- **Rupee budgets**: plan to a hard ₹ ceiling (or % of today's spend); today's rule is held to the same ceiling for a fair comparison
- **Market signals**: search momentum, look-to-book ratio, cancellation rate, last year's sell-out weeks, buy-price index
- **Dynamic pricing**: recommended sell price per product-week from price elasticity (premium in hot weeks, discount in quiet ones), shown against the rate card
- **Buy-price timing**: seasonal procurement prices, with the cheapest week to buy each product
- **Cancellations netted out** of demand (per product type, higher for business travel)
- **Stress test**: profit if demand lands 30% below to 30% above the forecast, against today's rule
- **Safety net**: if a solve would ever do worse than today's rule on the same scenarios, the engine falls back to it
- Actions read as BUY / LOCK+LIVE (lock part now, buy the rest live) / LIVE ONLY (buy nothing in advance)

**New in v9 (complete redesign)**
- **Flow**: cinematic landing → animated sign-in → command centre. Top nav (Home · Features · How it works · FAQ) and a language selector on every page
- **Multilingual**: English, हिन्दी, Español, Français, العربية (right-to-left) and 日本語 from one dictionary (`frontend/i18n.js`), switched live and remembered
- **Shock Meter** (the signature element): an analogue voltmeter whose needle is a demand shock. Your cursor swings it from −30% to +30%; it reads the engine's own stress test (STOCKSHOCK vs today's rule), arcs crackle on big shocks and the logo bolt charges with it
- **Volt, the robot co-pilot** on every page: asks which city you are pre-buying for, answers by text or voice in any of the 6 languages (Web Speech API; replies in the language you used, can read them aloud). Deterministic: it calls the engine and fills a template, so it never invents a number
- **Stress lab**: drag a demand shock and a price move and re-score the plan on all 60 futures (expected profit, P5, chance of loss, CVaR95, demand served, distribution chart) plus a **back-test scorecard** (win rate, excess profit, Sharpe, Sortino, max drawdown, profit factor, forecast-band coverage) on last year's weeks
- **Audit ledger**: every order is a double-entry hold → commit (or void / linked refund) in integer paise with idempotency keys, a SHA-256 hash chain, verify and reconcile buttons; SQLite triggers reject illegal state changes and edits to entries
- **Live world + alerts**: real 7-day weather (Open-Meteo) and FX (open.er-api.com) per city, no keys needed; SMS / WhatsApp (Twilio), email (SMTP) and HMAC-signed webhooks through a transactional outbox with retries and an SSRF guard. Missing keys are shown, never fatal
- **Command centre motion**: same film as the landing but its own: signal rings and data packets instead of sparks, and a calm tonal sound (glass bells, marimba) instead of electricity

Demand history is simulated because TBO's booking data is not public. Swap `stockshock/data.py:history()`
for a reader of TBO's export and everything else keeps working.

## Run it on your computer

```
pip install numpy pandas scipy scikit-learn
python backend/dev_server.py
```
Open http://localhost:8000. (`dev_server.py` needs nothing beyond the four libraries above.)

With FastAPI (adds interactive API docs at /docs):
```
pip install -r requirements.txt
uvicorn app:app --reload
```

## Put it online (free)

**Vercel**: push to GitHub; Vercel picks up the root `app.py` (which loads `backend/main.py`) and `requirements.txt`.

**Render**
1. Copy `others/render.yaml` to the repo root and push to GitHub.
2. On render.com: **New → Blueprint**, pick the repository. Render reads `render.yaml` and deploys.
3. Your site is live at `https://<service-name>.onrender.com`. The free plan sleeps when idle; the first visit
   after a nap takes ~30-50 s, and the site shows "Waking the server up" meanwhile.

**Docker / Hugging Face Spaces**: `docker build -f others/Dockerfile .`; it serves on port 7860.

## API

| Method | Path | What it returns |
|---|---|---|
| GET | `/api/catalog` | featured destinations, season types, Indian hubs |
| GET | `/api/search?q=kyoto` | any city (or airport code), ranked by size |
| GET | `/api/nearest?lat=46&lon=7.7` | the city nearest to a coordinate |
| GET | `/api/city?id=w95441` | destination profile: season, business mix, airport, hub, prices |
| GET | `/api/plan?city=w95441&risk=bold&kinds=hotel` | plan for any city; `kinds` = flight, hotel, activity, transfer; `origin=LHR` sets the flight origin |
| GET | `/api/replay?city=w95441` | proof: same weeks a year earlier, scored on what sold |
| GET | `/api/plan?dest=goa&weeks=8&budget=100&risk=balanced` | forecast, buy plan, KPIs, last-year replay |
| POST | `/api/plan` | same, for a custom city: `{"custom": {"name": "Coorg", "type": "hills", "popularity": 3}}` |
| GET/POST | `/api/frontier` | best expected profit at each risk level |
| GET | `/api/portfolio?ids=goa,dubai,w95441&budget_inr=30000000&risk=balanced` | one ₹ budget across several destinations |
| GET | `/api/radar?kinds=hotel` | destinations ranked by opportunity, plus alerts |

| GET | `/api/whatif?dest=goa&kinds=hotel&shock=-20&price=5` | the plan re-scored under a demand shock and a price move (risk metrics + histogram) |
| GET | `/api/backtest?dest=goa&kinds=hotel` | last year week by week: equity curves, win rate, Sharpe, drawdown, band coverage |
| GET | `/api/metrics` | the versioned metric definitions every screen uses |
| GET | `/api/live?lat=15.3&lon=74.1&cc=IN` | 7-day weather + FX (or a clear `unavailable`) |
| GET | `/api/ledger` · `/api/ledger/verify` | transactions, balances, hash-chain check |
| POST | `/api/ledger/hold` · `commit` · `cancel` · `reconcile` | order lifecycle (idempotent) |
| POST | `/api/notify` · GET `/api/notify/status` | queue an alert; outbox and configured channels |

Plan, replay and frontier also take `budget_inr` (a hard ₹ cap) and `kinds`.

`risk` is `careful`, `balanced` or `bold`. `budget` is a % of what today's rule (pre-buy last year's monthly
average) would spend.

## Real-world keys (optional)

Copy `.env.example` to `.env` (or set the variables on your host). Weather and FX need no keys. Without alert keys
every alert is still written to the outbox as `skipped_no_keys`.

## Folder layout

```
app.py              entry point for Vercel / uvicorn (loads backend/main.py)
requirements.txt    Python dependencies
frontend/           index.html + landing.js/.css (cinematic landing), console.html + app.js/style.css (command centre),
                    polish.js/.css (console enhancement layer), vendor/three.module.min.js (Three.js r160, local), data/ (land.png mask, cities)
backend/            main.py (FastAPI), dev_server.py (standard library), stockshock/ (engine + geo data)
others/             build_world.py (rebuilds geo data), Dockerfile, render.yaml
```

## Code map

- `backend/stockshock/world.py`: world city search, nearest city, destination profiling (type, business mix, airport, hub)
- `backend/stockshock/geo/`: city, airport and country tables built by `others/build_world.py` from open data
- `backend/stockshock/catalog.py`: featured destinations, season patterns, product generator and prices
- `backend/stockshock/data.py`: simulated weekly demand, festivals, search signal, cancellations, buy prices
- `backend/stockshock/forecast.py`: gradient boosting with calibrated low / likely / high ranges
- `backend/stockshock/optimize.py`: scenario-based optimiser with CVaR risk cap (HiGHS via SciPy)
- `backend/stockshock/service.py`: plan / replay / frontier / portfolio / radar logic behind the API
- `backend/main.py` (FastAPI) and `backend/dev_server.py` (standard library): the two ways to serve it
- `frontend/landing.js`: the landing page. Boot counter driven by real loading work (engine ping, radar scan, globe data); reticle cursor; magnetic buttons; cipher-decode headings; a GLSL background composited behind a Three.js scene; a camera that flies through 7 acts; today's top Radar opportunities as hoverable 3D shards on the globe (click one to plan it); a live alert ticker; optional procedural sound; Act 05 runs the real engine and falls back to a labelled in-browser simulation if the engine is unreachable. Works with WebGL off.
- `frontend/console.html` + `app.js`: the command centre (vanilla JS, no libraries)
- `frontend/polish.js`: additive layer for the console that never touches app state: boot log from real checks, electric particle field, reticle cursor, hold-to-confirm on bulk bookings, command palette (Ctrl/⌘ K, any city by name), evidence drawer for every plan and portfolio line (with a link to the raw engine JSON), J/K row navigation, KPI count-ups, view entrances, sound
- `frontend/fx-core.js` + `console-fx.js`: the shared visual core (GLSL background, Earth) running behind the command centre; the camera moves per module, the Earth follows the city you are planning (flights draw the live route), Radar shards sit on the globe; signal rings mark each module you open and a data packet flies from every Book button to the cart; cards are glass, rise in on scroll and decode their headings. Falls back to the 2D field without WebGL
- `frontend/i18n.js` + `i18n-in.js`: one dictionary for 17 languages (13 Indian), `t(key)`, live re-render, RTL for Urdu/Arabic, per-key English fallback
- `frontend/reel.js`: the 15-second ad + photo reel hero (camera-tour engine: shots as data, one eased sampler; bolt / whip / punch cuts; written STOCKSHOCK end card; live radar captions; offline fallbacks)
- `others/fetch_reel_photos.py`: downloads the reel photos + CREDITS.md for offline demos
- `frontend/tour.js`: first-run tour (new accounts only, once)
- `frontend/ovmap.js`: the overview live opportunity map + today's brief
- `frontend/meter.js`: the Shock Meter signature element
- `frontend/volt.js`: Volt, the robot co-pilot (intent parsing in 6 languages, engine calls, voice in/out)
- `frontend/signin.html` + `signin.js`: animated sign-in (GLSL background + a 3D vault that charges as you type; demo accounts PBKDF2-hashed in the browser)
- `frontend/console-v9.js`: Stress lab, Ledger, Live & alerts, the signed-in user, and the order → ledger sync
- `frontend/console-sound.js`: the command centre's tonal synth (not the landing's electricity)
- `backend/stockshock/extras.py`: what-if, back-test scorecard, metric registry
- `backend/stockshock/ledger.py` + `store.py`: double-entry ledger and the SQLite file (`backend/var/`)
- `backend/stockshock/notify.py`: transactional outbox, Twilio / SMTP / signed webhook delivery
- `backend/stockshock/live.py`: Open-Meteo weather and exchange rates with caching
- `others/build_landmask.py`: rebuilds `frontend/data/land.png` from Natural Earth 1:50m land polygons
