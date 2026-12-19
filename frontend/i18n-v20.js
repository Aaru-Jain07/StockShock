/* STOCKSHOCK v20 strings: the long landing copy, the v16 to v19 labels and the photo-credits link in all 17 languages.
   English and Hindi are inline; every other language's pack (frontend/i18n/v20-xx.js, ~5 to 9 KB gzipped) is fetched only
   when that language is shown, so visitors don't download fifteen dictionaries they never read.
   Written by the team's assistant; native review is still recommended. tests/test_site.py checks every key and placeholder. */
(function () {
  if (!window.I18N) return;
  I18N.extend({ en: {"ft.credits": "Photo credits", "q.5a": "English, 12 Indian languages (हिन्दी, বাংলা, తెలుగు, मराठी, தமிழ், ગુજરાતી, اردو, ಕನ್ನಡ, ଓଡ଼ିଆ, മലയാളം, ਪੰਜਾਬੀ, অসমীয়া), Español, Français, العربية and 日本語, on every page. Urdu and Arabic read right to left. Volt understands voice and text in each."}, hi: {"ft.credits": "फ़ोटो श्रेय", "q.5a": "हर पेज पर अंग्रेज़ी, 12 भारतीय भाषाएँ (हिन्दी, বাংলা, తెలుగు, मराठी, தமிழ், ગુજરાતી, اردو, ಕನ್ನಡ, ଓଡ଼ିଆ, മലയാളം, ਪੰਜਾਬੀ, অসমীয়া), Español, Français, العربية और 日本語। उर्दू और अरबी दाएँ से बाएँ पढ़ी जाती हैं। Volt हर भाषा में आवाज़ और टेक्स्ट समझता है।", "tour.tabs": "दस मॉड्यूल टैब के रूप में। कुंजी 1 से 9 और 0 सीधे उन पर ले जाती हैं।", "tour.dock": "Volt यहाँ रहता है: किसी भी भाषा में लिखकर या बोलकर पूछें, और जो हुआ वह गतिविधि में देखें।"} });
  const PACKS = ["bn", "te", "mr", "ta", "gu", "ur", "kn", "or", "ml", "pa", "as", "es", "fr", "ar", "ja"], V = "1", loaded = {};
  const src = (l) => "i18n/v20-" + l + ".js?v=" + V;
  let first = "en";
  try { first = localStorage.getItem("ss_lang") || (navigator.language || "en").slice(0, 2); } catch (e) {}
  // the chosen language's pack loads before the page paints, so the first screen is already translated
  if (PACKS.includes(first) && document.readyState === "loading") { loaded[first] = 1; document.write('<script src="' + src(first) + '"><\/script>'); }
  // a language picked later loads its pack, then the page re-renders in it
  addEventListener("ss:lang", (e) => {
    const l = e.detail && e.detail.lang;
    if (!PACKS.includes(l) || loaded[l]) return;
    loaded[l] = 1;
    const s = document.createElement("script"); s.src = src(l);
    s.onload = () => { if (I18N.lang === l) { I18N.apply(); dispatchEvent(new CustomEvent("ss:lang", { detail: { lang: l } })); } };
    s.onerror = () => { loaded[l] = 0; };
    document.head.appendChild(s);
  });
  window.SS_I18N_PACKS = { list: PACKS, src };
})();
