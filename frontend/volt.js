/* VOLT — STOCKSHOCK's robot co-pilot. Same brain on every page (landing, sign-in, command centre).
   Deterministic: it parses intent in 6 languages, calls the real engine, and fills a translated template with the
   engine's numbers. It never writes a figure itself. Voice in (Web Speech API, any selected language), voice out optional.
   XSS-safe: every message is built with textContent. */
(function () {
  const API = (window.STOCKSHOCK_API || "") + "/api";
  let replyLang = null;   // Volt answers in the language you wrote or spoke in (script-detected), else the UI language
  const t = (k, v) => (window.I18N ? I18N.t(k, v, replyLang || undefined) : k);
  const ui = () => (window.I18N ? I18N.lang : "en");
  // reply in the script the user wrote in; Devanagari = Hindi unless the UI is Marathi, Bengali script = Bengali unless the UI is Assamese
  const detect = (s) => /[\u0900-\u097F]/.test(s) ? (ui() === "mr" ? "mr" : "hi") : /[\u0980-\u09FF]/.test(s) ? (ui() === "as" || /[ৰৱ]/.test(s) ? "as" : "bn")
    : /[\u0A00-\u0A7F]/.test(s) ? "pa" : /[\u0A80-\u0AFF]/.test(s) ? "gu" : /[\u0B00-\u0B7F]/.test(s) ? "or" : /[\u0B80-\u0BFF]/.test(s) ? "ta"
    : /[\u0C00-\u0C7F]/.test(s) ? "te" : /[\u0C80-\u0CFF]/.test(s) ? "kn" : /[\u0D00-\u0D7F]/.test(s) ? "ml"
    : /[\u0600-\u06FF]/.test(s) ? (/[ٹڈڑںےہکگ]/.test(s) || ui() === "ur" ? "ur" : "ar") : /[\u3040-\u30FF\u4E00-\u9FFF]/.test(s) ? "ja"
    : /[¿¡ñ]|\b(hoteles|vuelos|qué|cómo|demanda)\b/i.test(s) ? "es" : /\b(hôtels?|vols|météo|quelles?|demande|et si)\b|[àâçèêëîôûœ]/i.test(s) ? "fr" : null;
  const lang = () => (window.I18N ? I18N.lang : "en");
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CONSOLE = document.body.classList.contains("in-console");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function inr(x) { const s = x < 0 ? "−" : "", a = Math.abs(x); return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(1)} L` : `${s}₹${Math.round(a).toLocaleString("en-IN")}`; }
  const getJSON = (u, opt = {}, ms = 15000) => { const c = new AbortController(); const tm = setTimeout(() => c.abort(), ms); return fetch(u, { ...opt, signal: c.signal }).then((r) => r.json().then((j) => (r.ok ? j : Promise.reject(j)))).finally(() => clearTimeout(tm)); };

  /* ------------------------------------------------------------ vocabulary (6 languages) */
  const W = {
    hotel: ["hotel", "hotels", "stay", "room", "rooms", "होटल", "कमरे", "hoteles", "hôtel", "hôtels", "فندق", "فنادق", "ホテル", "宿", "हॉटेल", "হোটেল", "హోటల్", "ஹோட்டல்", "હોટેલ", "ہوٹل", "ಹೋಟೆಲ್", "ହୋଟେଲ", "ഹോട്ടൽ", "ਹੋਟਲ", "রুম", "தங்கும்"],
    flight: ["flight", "flights", "fly", "air", "उड़ान", "फ्लाइट", "फ़्लाइट", "vuelo", "vuelos", "vol", "vols", "avion", "رحلة", "رحلات", "طيران", "フライト", "航空", "便", "विमान", "ফ্লাইট", "বিমান", "ఫ్లైట్", "విమాన", "விமான", "ફ્લાઇટ", "پرواز", "ವಿಮಾನ", "ଫ୍ଲାଇଟ", "ବିମାନ", "ഫ്ലൈറ്റ്", "വിമാന", "ਫਲਾਈਟ", "ਉਡਾਣ"],
    exp: ["experience", "experiences", "activity", "activities", "tour", "tours", "pass", "passes", "transfer", "अनुभव", "experiencia", "experiencias", "expérience", "activité", "activités", "تجربة", "تجارب", "体験", "アクティビティ", "অভিজ্ঞতা", "అనుభవ", "அனுபவ", "અનુભવ", "تجربات", "ಅನುಭವ", "ଅନୁଭୂତି", "അനുഭവ", "ਤਜਰਬ"],
    careful: ["careful", "safe", "cautious", "conservative", "सावधान", "prudente", "prudent", "حذر", "慎重", "सावध", "সতর্ক", "সাৱধান", "జాగ్రత్త", "கவனம்", "સાવચેત", "محتاط", "ಎಚ್ಚರಿಕೆ", "ସତର୍କ", "ശ്രദ്ധ", "ਸਾਵਧਾਨ"],
    bold: ["bold", "aggressive", "risky", "साहसी", "audaz", "audacieux", "جريء", "大胆", "धाडसी", "সাহসী", "ధైర్య", "துணிவு", "સાહસિક", "دلیر", "ಧೈರ್ಯ", "ସାହସୀ", "ധീര", "ਦਲੇਰ"],
    radar: ["radar", "opportunit", "top", "best", "अवसर", "रडार", "oportunidad", "opportunité", "فرص", "الفرص", "チャンス", "機会", "レーダー"],
    portfolio: ["portfolio", "पोर्टफ़ोलियो", "पोर्टफोलियो", "cartera", "portefeuille", "محفظة", "ポートフォリオ"],
    whatif: ["what if", "shock", "drop", "drops", "fall", "falls", "rise", "rises", "if demand", "अगर", "गिरे", "बढ़े", "y si", "si la demanda", "cae", "sube", "et si", "baisse", "hausse", "ماذا لو", "انخفض", "ارتفع", "もし", "下が", "上が"],
    weather: ["weather", "rain", "forecast for", "मौसम", "बारिश", "clima", "tiempo", "lluvia", "météo", "pluie", "طقس", "الطقس", "مطر", "天気", "雨"],
    fx: ["currency", "exchange", "fx", "rate", "मुद्रा", "विनिमय", "divisa", "cambio", "devise", "taux", "عملة", "صرف", "為替", "通貨"],
    ledger: ["ledger", "spent", "audit", "balance", "लेजर", "खाता", "libro mayor", "grand livre", "دفتر", "台帳"],
    alert: ["alert", "notify", "sms", "whatsapp", "email", "text me", "message me", "अलर्ट", "सूचना", "aviso", "alerta", "avísame", "alerte", "alerte-moi", "تنبيه", "نبّهني", "نبهني", "通知"],
    // asked without a city these mean "where should I look"; with a city named they are a plan for that city
    radarSoft: ["where should", "which city", "which place", "where to", "where can", "what should i", "should i buy", "should i pre-buy", "what to buy", "this week",
      "कहाँ", "किस शहर", "क्या खरीदूँ", "dónde", "qué ciudad", "où ", "quelle ville", "どこ"],
    proof: ["beat", "won ", "win ", "season", "does it work", "how good", "results", "better than", "proof", "prove", "track record",
      "जीता", "सबूत", "सीज़न", "temporada", "saison", "موسم", "シーズン", "勝"],
    backtest: ["backtest", "back-test", "last year", "replay", "पिछले साल", "año pasado", "an dernier", "l'an dernier", "العام الماضي", "昨年", "去年"],
    neg: ["drop", "drops", "fall", "falls", "down", "less", "गिरे", "घटे", "cae", "baja", "baisse", "انخفض", "下が", "減"],
  };
  const ALIAS = {
    goa: ["गोवा", "ゴア", "غوا", "গোয়া", "গোৱা", "గోవా", "கோவா", "ગોવા", "گوا", "ಗೋವಾ", "ଗୋଆ", "ഗോവ", "ਗੋਆ"],
    dubai: ["दुबई", "دبي", "ドバイ", "dubái", "dubaï", "দুবাই", "దుబాయ్", "துபாய்", "દુબઈ", "دبئی", "ದುಬೈ", "ଦୁବାଇ", "ദുബായ്", "ਦੁਬਈ"],
    bali: ["बाली", "بالي", "バリ", "বালি", "బాలి", "பாலி", "બાલી", "بالی", "ಬಾಲಿ", "ବାଲି", "ബാലി", "ਬਾਲੀ"],
    london: ["लंदन", "لندن", "ロンドン", "londres", "লন্ডন", "లండన్", "லண்டன்", "લંડન", "ಲಂಡನ್", "ଲଣ୍ଡନ", "ലണ്ടൻ", "ਲੰਡਨ"], paris: ["पेरिस", "باريس", "パリ", "parís"], singapore: ["सिंगापुर", "سنغافورة", "シンガポール", "singapur", "singapour"],
    bangkok: ["बैंकॉक", "بانكوك", "バンコク"], maldives: ["मालदीव", "المالديف", "モルディブ", "maldivas"], jaipur: ["जयपुर", "ジャイプール"], manali: ["मनाली"],
    mumbai: ["मुंबई", "مومباي", "ムンバイ", "bombay"], delhi: ["दिल्ली", "دلهي", "デリー"], phuket: ["फुकेत", "بوكيت", "プーケット"], mauritius: ["मॉरीशस", "موريشيوس", "mauricio", "maurice"],
    abudhabi: ["अबू धाबी", "أبوظبي", "アブダビ", "abu dhabi"], agra: ["आगरा", "アーグラ"], varanasi: ["वाराणसी", "बनारस"], udaipur: ["उदयपुर"], shimla: ["शिमला"],
    leh: ["लेह", "ladakh", "लद्दाख"], srinagar: ["श्रीनगर"], interlaken: ["इंटरलाकेन", "swiss alps", "switzerland"], andaman: ["अंडमान"], bengaluru: ["बेंगलुरु", "bangalore"],
    rishikesh: ["ऋषिकेश"], darjeeling: ["दार्जिलिंग"], munnar: ["मुन्नार"], amritsar: ["अमृतसर"], pondicherry: ["पुडुचेरी", "pondicherry"], alleppey: ["अलेप्पी"],
  };
  const has = (txt, list) => list.some((w) => txt.includes(w));
  const STOP = new Set(["what", "if", "in", "for", "the", "a", "an", "of", "to", "me", "my", "show", "plan", "please", "and", "with", "at", "on", "is", "how", "about", "this", "week",
    "demand", "drops", "drop", "rises", "falls", "en", "de", "la", "le", "les", "el", "los", "las", "pour", "para", "à", "por", "dans", "y", "et", "si", "weather", "hotels", "hotel",
    "flights", "flight", "careful", "bold", "balanced", "experiences", "last", "year", "top", "best", "opportunities", "alert", "ledger", "rate", "currency", "exchange"]);

  let CAT = null;
  const catalog = () => CAT || (CAT = getJSON(API + "/catalog").then((c) => c.destinations).catch(() => { CAT = null; return []; }));

  async function findCity(text) {
    const f = fold(text), dests = await catalog();
    for (const d of dests) {
      const n = fold(d.name).replace(/ \(.*\)/, "");
      if (n.length >= 3 && new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(f)) return { featured: true, ...d };
    }
    for (const [id, al] of Object.entries(ALIAS)) if (al.some((a) => f.includes(fold(a)))) { const d = dests.find((x) => x.id === id); if (d) return { featured: true, ...d }; }
    const toks = f.replace(/[^a-z\s'-]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
    const cands = []; for (let i = 0; i < toks.length - 1; i++) cands.push(toks[i] + " " + toks[i + 1]); cands.push(...toks);
    for (const c of cands.slice(0, 4)) {
      try { const r = await getJSON(`${API}/search?q=${encodeURIComponent(c)}&limit=1`, {}, 5000); const x = r.results && r.results[0]; if (x && fold(x.name).startsWith(c.split(" ")[0])) { if (/^w\d+$/.test(x.id)) fetch(API + "/atlas/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id }) }).catch(() => {}); return x; } } catch (e) { /* try next */ }
    }
    return null;
  }
  function parse(text) {
    const f = fold(text), raw = String(text);
    const pm = raw.match(/([+\-−]?\d{1,2})\s*(%|٪|percent|प्रतिशत|por ciento|pour cent)/i);
    let shock = pm ? parseInt(pm[1].replace("−", "-"), 10) : null;
    if (shock != null && shock > 0 && has(f, W.neg)) shock = -shock;
    const kind = has(f, W.flight) ? "flight" : has(f, W.exp) ? "exp" : has(f, W.hotel) ? "hotel" : null;
    const risk = has(f, W.careful) ? "careful" : has(f, W.bold) ? "bold" : "balanced";
    let intent = "plan";
    if (has(f, W.alert)) intent = "alert";
    else if (has(f, W.ledger)) intent = "ledger";
    else if (has(f, W.proof)) intent = "proof";
    else if (has(f, W.backtest)) intent = "backtest";
    else if (shock != null || has(f, ["what if", "ماذا لو", "もし", "y si", "et si", "क्या होगा"])) intent = "whatif";
    else if (has(f, W.weather)) intent = "weather";
    else if (has(f, W.fx)) intent = "fx";
    else if (has(f, W.portfolio)) intent = "portfolio";
    else if (has(f, W.radar)) intent = "radar";
    else if (has(f, W.radarSoft)) intent = "radarSoft";
    else if (/^(help|\?|मदद|ayuda|aide|مساعدة|ヘルプ)/.test(f.trim())) intent = "help";
    return { intent, kind, risk, shock };
  }
  const KINDS = { hotel: "hotel", flight: "flight", exp: "activity,transfer" };
  const MOD = { hotel: "hotels", flight: "flights", exp: "experiences" };
  const KLBL = { hotel: "kind.hotel", flight: "kind.flight", exp: "kind.exp" };
  const where = (c) => (c.featured ? `dest=${encodeURIComponent(c.id)}` : `city=${encodeURIComponent(c.id)}`);
  const sel = (c) => (c.featured ? { dest: c.id, name: c.name, cc: c.cc, airport: c.airport } : { city: c.id, name: c.name, cc: c.cc, airport: c.airport });
  const pretty = (s) => s.charAt(0) + s.slice(1).toLowerCase();

  async function answer(text) {
    const p = parse(text);
    if (p.intent === "radarSoft") p.intent = (await findCity(text)) ? "plan" : "radar";
    if (p.intent === "help") return { text: t("v.help") };
    if (p.intent === "radar") {
      const r = await getJSON(API + "/radar?limit=5");
      const list = (r.rows || []).slice(0, 3).map((x) => `${x.dest} · ${x.product} (${x.score})`).join("; ");
      return { text: t("v.radar", { list }), actions: [{ label: t("v.openIt"), mod: "radar" }] };
    }
    if (p.intent === "ledger") {
      const s = await getJSON(API + "/ledger?limit=5"), c = s.counts || {};
      return { text: t("v.ledger", { applied: c.applied || 0, inflight: c.inflight || 0, void: c.void || 0, chain: s.chain.ok ? "✓ OK" : "✗ BROKEN", n: s.chain.entries }), actions: [{ label: t("v.openIt"), mod: "ledger" }] };
    }
    if (p.intent === "alert") {
      let tok = ""; try { tok = localStorage.getItem("ss_token") || ""; } catch (e) {}
      let r;
      try { r = await getJSON(API + "/notify", { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: JSON.stringify({ event: "volt.alert", text: `Volt alert requested: "${String(text).slice(0, 140)}"` }) }); }
      catch (e) { return { text: (e && (e.error || e.detail)) || t("v.alertNoKeys"), actions: [{ label: t("v.openIt"), mod: "live" }] }; }
      const on = r.sent_to || [];
      return { text: r.note || (on.length ? t("v.alert", { sent: on.join(", ") }) : t("v.alertNoKeys")), actions: [{ label: t("v.openIt"), mod: "live" }] };
    }
    if (p.intent === "portfolio") return { text: t("mod.portfolio.d"), actions: [{ label: t("v.openIt"), mod: "portfolio" }] };
    if (p.intent === "proof") {      // the engine's season replay: one city if named, else all four featured cities
      const pc = (x) => (x == null ? "—" : (x >= 0 ? "+" : "") + Math.round(x) + "%");
      const named = await findCity(text);
      if (named && named.featured) {
        const r = await getJSON(`${API}/proof?dest=${encodeURIComponent(named.id)}`), w = r.windows, s2 = r.season_total;
        return { text: t("v.proofCity", { city: named.name, won: w.won, total: w.n, tied: w.tied, lost: w.lost, ss: inr(s2.stockshock_profit), td: inr(s2.today_profit), up: pc(s2.profit_uplift_pct) }), actions: [{ label: t("v.openIt"), mod: "lab", sel: sel(named) }] };
      }
      const r = await getJSON(`${API}/proof/cities`), T = r.total;
      return { text: t("v.proof", { n: r.cities.length, won: T.won, total: T.n, up: pc(T.profit_uplift_pct), ss: inr(T.stockshock_profit), td: inr(T.today_profit), upf: pc(T.profit_uplift_vs_smart_pct) }), actions: [{ label: t("v.openIt"), mod: "lab" }] };
    }
    const city = (await findCity(text)) || (p.intent === "plan" && !p.kind ? null : (await catalog()).find((d) => d.id === "goa"));
    if (!city) {   // a question with no city: offer where to look this week rather than a dead end
      try {
        const r = await getJSON(API + "/radar?limit=5"), list = (r.rows || []).slice(0, 3).map((x) => `${x.dest} · ${x.product} (${x.score})`).join("; ");
        if (list) return { text: t("v.radar", { list }) + " " + t("v.unknown", { help: t("v.help") }), actions: [{ label: t("v.openIt"), mod: "radar" }] };
      } catch (e) { /* engine offline */ }
      return { text: t("v.unknown", { help: t("v.help") }) };
    }
    const c = city.featured ? city : { ...city, featured: false };
    const kind = p.kind || "hotel";
    if (p.intent === "weather" || p.intent === "fx") {
      const lv = await getJSON(`${API}/live?lat=${c.lat}&lon=${c.lon}&cc=${c.cc || ""}`);
      if (p.intent === "fx") return lv.fx.status === "unavailable" ? { text: t("v.offline", { city: c.name }) } : { text: t("v.fx", { cur: lv.fx.currency, rate: lv.fx.inr_per_unit, src: lv.fx.source }) };
      if (lv.weather.status === "unavailable") return { text: t("v.offline", { city: c.name }) };
      const days = lv.weather.days.slice(0, 3).map((d) => `${d.label} ${Math.round(d.tmax)}° · ${d.rain_pct ?? 0}%`).join(", ");
      return { text: t("v.weather", { city: c.name, note: lv.weather.note, days }), actions: [{ label: t("v.openIt"), mod: "live", sel: sel(c) }] };
    }
    if (p.intent === "whatif") {
      const shock = p.shock ?? -20;
      const r = await getJSON(`${API}/whatif?${where(c)}&kinds=${KINDS[kind]}&risk=${p.risk}&shock=${shock}`);
      return { text: t("v.whatif", { city: c.name, shock: (shock > 0 ? "+" : "") + shock, profit: inr(r.stockshock.exp_profit), pl: r.stockshock.prob_loss, today: inr(r.today.exp_profit), tpl: r.today.prob_loss }), actions: [{ label: t("v.openIt"), mod: "lab", sel: sel(c), kind, shock }] };
    }
    if (p.intent === "backtest") {
      const r = await getJSON(`${API}/backtest?${where(c)}&kinds=${KINDS[kind]}&risk=${p.risk}`), m = r.metrics;
      return { text: t("v.backtest", { city: c.name, win: m.win_rate, excess: inr(m.excess), sharpe: m.sharpe ?? "—", dd: inr(m.max_drawdown) }), actions: [{ label: t("v.openIt"), mod: "lab", sel: sel(c), kind }] };
    }
    const r = await getJSON(`${API}/plan?${where(c)}&kinds=${KINDS[kind]}&risk=${p.risk}&weeks=8`);
    const k = r.kpis, pr = (r.products || [])[0], w = pr && pr.weeks && pr.weeks[0];
    const first = w ? `${pr.name} → ${w.action} ${w.q}` : "—";
    // worst5_loss below zero means even the worst 5% of futures make money: say so, instead of a "loss" of minus something
    const base = { city: c.name, kind: pretty(t(KLBL[kind])), risk: pretty(t("risk." + p.risk)), profit: inr(k.stockshock.expected_profit), today: inr(k.today.expected_profit), spend: inr(k.stockshock.spend), first };
    const worstLoss = k.stockshock.worst5_loss;
    return { text: worstLoss <= 0 ? t("v.plan2", { ...base, gain: inr(-worstLoss) }) : t("v.plan", { ...base, worst: inr(worstLoss) }),
      actions: [{ label: t("v.openIt"), mod: MOD[kind], sel: sel(c), risk: p.risk }] };
  }

  /* ------------------------------------------------------------ thread (shared across pages for this tab) */
  const store = {
    get() { try { return JSON.parse(sessionStorage.getItem("ss_volt") || "[]"); } catch (e) { return []; } },
    put(a) { try { sessionStorage.setItem("ss_volt", JSON.stringify(a.slice(-40))); } catch (e) {} },
  };
  let thread = store.get();

  /* ------------------------------------------------------------ the robot */
  function robotSVG() {
    const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"); s.setAttribute("viewBox", "0 0 64 72"); s.setAttribute("aria-hidden", "true");
    const add = (tag, attrs, parent = s) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };
    add("line", { x1: 32, y1: 4, x2: 32, y2: 14, class: "vb-ant" });
    add("path", { d: "M34 0 28 7h4l-2 6 6-8h-4z", class: "vb-bolt" });
    add("rect", { x: 8, y: 14, width: 48, height: 36, rx: 12, class: "vb-head" });
    add("rect", { x: 14, y: 22, width: 36, height: 18, rx: 8, class: "vb-visor" });
    const eyes = add("g", { class: "vb-eyes" });
    add("circle", { cx: 24, cy: 31, r: 4.2, class: "vb-eye" }, eyes); add("circle", { cx: 40, cy: 31, r: 4.2, class: "vb-eye" }, eyes);
    const mouth = add("g", { class: "vb-mouth" }); [26, 30, 34, 38].forEach((x) => add("rect", { x, y: 44, width: 2.4, height: 3, rx: 1 }, mouth));
    add("rect", { x: 18, y: 54, width: 28, height: 14, rx: 6, class: "vb-body" });
    add("circle", { cx: 32, cy: 61, r: 3, class: "vb-core" });
    add("rect", { x: 2, y: 26, width: 6, height: 12, rx: 3, class: "vb-ear" }); add("rect", { x: 56, y: 26, width: 6, height: 12, rx: 3, class: "vb-ear" });
    return s;
  }
  const root = el("div", "vbot" + (CONSOLE ? " in-cc" : ""));
  const bot = el("button", "volt-bot mag"); bot.type = "button"; bot.setAttribute("data-i18n-aria", "v.open"); bot.appendChild(robotSVG());
  const badge = el("span", "volt-badge", "1"); bot.appendChild(badge);
  const panel = el("section", "volt-panel xcard"); panel.setAttribute("aria-label", "Volt"); panel.hidden = true;
  const head = el("header", "vp-head");
  const hb = el("div", "vp-id"); const role = el("span"); role.dataset.i18n = "v.role"; hb.append(el("b", null, "VOLT"), role);
  const langSel = el("select", "lang-sel mini"); langSel.setAttribute("data-lang-select", ""); langSel.setAttribute("data-i18n-aria", "nav.lang");
  const close = el("button", "vp-x", "×"); close.type = "button"; close.setAttribute("aria-label", "Close");
  const tourB = el("button", "vp-tour"); tourB.type = "button"; tourB.dataset.i18n = "cc.tour"; tourB.textContent = "Tour";
  tourB.addEventListener("click", () => { if (window.SS_TOUR) SS_TOUR.start(true); else location.href = "signin.html"; });
  if (!CONSOLE) tourB.hidden = true;
  head.append(hb, tourB, langSel, close);
  const honest = el("p", "vp-honest"); honest.dataset.i18n = "v.honest";
  const list = el("div", "vp-thread"); list.setAttribute("role", "log"); list.setAttribute("aria-live", "polite");
  const chips = el("div", "vp-chips");
  ["v.chip1", "v.chip2", "v.chip3", "v.chip4"].forEach((k) => { const b = el("button", "chip"); b.type = "button"; b.dataset.i18n = k; b.addEventListener("click", () => send(b.textContent)); chips.appendChild(b); });
  const form = el("form", "vp-comp");
  const mic = el("button", "vp-mic"); mic.type = "button"; mic.setAttribute("data-i18n-aria", "v.mic"); mic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const inp = el("input", "vp-in"); inp.type = "text"; inp.autocomplete = "off"; inp.setAttribute("data-i18n-ph", "v.ph"); inp.setAttribute("aria-label", "Message");
  const go = el("button", "vp-send"); go.type = "submit"; go.dataset.i18n = "v.send";
  form.append(mic, inp, go);
  const spk = el("label", "vp-speak"); const spkIn = el("input"); spkIn.type = "checkbox"; const spkT = el("span"); spkT.dataset.i18n = "v.speak"; spk.append(spkIn, spkT);
  try { spkIn.checked = localStorage.getItem("ss_volt_tts") === "1"; } catch (e) {}
  spkIn.addEventListener("change", () => { try { localStorage.setItem("ss_volt_tts", spkIn.checked ? "1" : "0"); } catch (e) {} });
  panel.append(head, honest, list, chips, form, spk);
  root.append(panel, bot);
  document.body.appendChild(root);
  // v16 (BriefReady layout): in the command centre Volt lives in the right-hand column as the assistant + activity thread;
  // on narrow screens that column becomes a slide-over that the robot opens and closes
  const dock = CONSOLE && document.getElementById("voltDock");
  if (dock) { dock.prepend(panel); panel.hidden = false; root.classList.add("docked"); }
  const docked = () => dock && getComputedStyle(dock).position !== "fixed";
  if (window.I18N) { I18N.bindSelects(root); I18N.apply(root); if (dock) { I18N.bindSelects(panel); I18N.apply(panel); } }

  /* eyes follow the pointer (lerped, capped), blink on a random timer, mouth moves while talking */
  const eyes = bot.querySelector(".vb-eyes"); const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let botR = null; const reR = () => (botR = null); addEventListener("resize", reR); addEventListener("scroll", reR, { passive: true });
  addEventListener("pointermove", (e) => { const r = botR || (botR = bot.getBoundingClientRect()), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 260); look.tx = dx / d * 3.2 * k; look.ty = dy / d * 2.4 * k; }, { passive: true });
  (function loop() {
    if (!document.hidden && (Math.abs(look.tx - look.x) > 0.01 || Math.abs(look.ty - look.y) > 0.01)) {
      look.x += (look.tx - look.x) * 0.14; look.y += (look.ty - look.y) * 0.14; eyes.setAttribute("transform", `translate(${look.x.toFixed(2)} ${look.y.toFixed(2)})`);
    }
    requestAnimationFrame(loop);
  })();
  (function blink() { setTimeout(() => { bot.classList.add("blink"); setTimeout(() => bot.classList.remove("blink"), 140); blink(); }, 2200 + Math.random() * 3800); })();
  const talk = (ms) => { root.classList.add("talk"); clearTimeout(talk.t); talk.t = setTimeout(() => root.classList.remove("talk"), ms); };

  /* ------------------------------------------------------------ rendering */
  function bubble(m) {
    const b = el("div", "vmsg " + (m.who === "volt" ? "from-volt" : "from-you"));
    const who = el("span", "vwho", m.who === "volt" ? "VOLT" : (m.name || "YOU")); b.appendChild(who);
    const body = el("p", null, m.key ? t(m.key) : m.text); if (m.key) body.dataset.i18n = m.key; b.appendChild(body);
    if (m.voice) b.appendChild(el("span", "vtag", "🎙 " + (m.lang || "").toUpperCase()));
    (m.actions || []).forEach((a) => { const x = el("button", "vact", a.label + " →"); x.type = "button"; x.addEventListener("click", () => act(a)); b.appendChild(x); });
    return b;
  }
  function render() { list.textContent = ""; thread.forEach((m) => list.appendChild(bubble(m))); list.scrollTop = list.scrollHeight; dispatchEvent(new CustomEvent("ss:volt-thread", { detail: thread })); }
  function push(m) { thread.push(m); store.put(thread); list.appendChild(bubble(m)); list.scrollTop = list.scrollHeight; dispatchEvent(new CustomEvent("ss:volt", { detail: m })); }
  function act(a) {
    const h = a.sel ? { mod: a.mod, sel: a.sel, risk: a.risk } : null;
    try { if (h) sessionStorage.setItem("ss_handoff", JSON.stringify(h)); if (a.mod === "lab") sessionStorage.setItem("ss_lab", JSON.stringify({ sel: a.sel, kind: a.kind, shock: a.shock })); } catch (e) {}
    if (CONSOLE) location.hash = `#/console/${a.mod}/v${Date.now().toString(36)}`;
    else location.href = `signin.html?next=${encodeURIComponent("console.html#/console/" + a.mod)}`;
  }
  function speak(text, l) {
    if (!spkIn.checked || !("speechSynthesis" in window)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = window.I18N ? I18N.speech(l) : "en-IN"; u.rate = 1.05; speechSynthesis.speak(u); } catch (e) {}
  }
  let busy = false;
  async function send(text, voice = false) {
    text = String(text || "").trim(); if (!text || busy) return;
    busy = true; inp.value = "";
    let name = "YOU"; try { const u = JSON.parse(sessionStorage.getItem("ss_user") || "null"); if (u && u.name) name = u.name.toUpperCase().slice(0, 14); } catch (e) {}
    replyLang = detect(text);
    push({ who: "you", text, voice, lang: replyLang || lang(), name });
    const wait = el("div", "vmsg from-volt wait"); wait.appendChild(el("span", "vwho", "VOLT")); wait.appendChild(el("p", null, t("v.thinking"))); list.appendChild(wait); list.scrollTop = list.scrollHeight;
    talk(900);
    let r;
    try { r = await answer(text); } catch (e) { r = { text: e && e.error ? String(e.error) : t("v.apiDown") }; }
    wait.remove(); push({ who: "volt", ...r }); talk(Math.min(4000, 600 + r.text.length * 18)); speak(r.text, replyLang);
    replyLang = null;
    busy = false;
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); send(inp.value); });

  /* voice in: any selected language; text-only fallback */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  mic.addEventListener("click", () => {
    if (!SR) { push({ who: "volt", key: "v.novoice" }); mic.disabled = true; return; }
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = window.I18N ? I18N.speech() : "en-IN"; rec.interimResults = true; rec.maxAlternatives = 1;
    mic.classList.add("rec"); inp.placeholder = t("v.listen");
    let finalText = "";
    rec.onresult = (e) => { let s = ""; for (const r of e.results) { s += r[0].transcript; if (r.isFinal) finalText = s; } inp.value = s; };
    rec.onend = () => { mic.classList.remove("rec"); inp.placeholder = t("v.ph"); const s = finalText || inp.value; rec = null; if (s) send(s, true); };
    rec.onerror = () => { mic.classList.remove("rec"); rec = null; inp.placeholder = t("v.ph"); };
    try { rec.start(); } catch (e) { rec = null; mic.classList.remove("rec"); }
  });
  if (!SR) mic.title = t("v.novoice");

  /* ------------------------------------------------------------ open / close; Volt asks first */
  function open() {
    if (dock) dock.classList.add("open");
    panel.hidden = false; root.classList.add("open"); badge.hidden = true;
    if (!thread.some((m) => m.key === "v.ask")) push({ who: "volt", key: "v.ask" });
    setTimeout(() => inp.focus({ preventScroll: true }), 60); talk(1400);
  }
  function shut() { if (dock) { dock.classList.remove("open"); root.classList.remove("open"); return; } panel.hidden = true; root.classList.remove("open"); }
  const isOpen = () => (dock ? docked() ? document.activeElement === inp : dock.classList.contains("open") : !panel.hidden);
  bot.addEventListener("click", () => (isOpen() && !docked() ? shut() : open()));
  close.addEventListener("click", shut);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && (dock ? !docked() && dock.classList.contains("open") : !panel.hidden)) shut(); });
  addEventListener("ss:lang", () => { if (rec) rec.lang = I18N.speech(); render(); });
  render();
  badge.hidden = thread.length > 0;
  // in the command centre Volt opens itself once per tab, so its question is the first thing in the thread
  if (CONSOLE && !thread.some((m) => m.key === "v.ask")) setTimeout(() => (dock && docked() ? push({ who: "volt", key: "v.ask" }) : open()), 1600);
  window.VOLT = { open, close: shut, send, answer, parse };
  void REDUCED;
})();
