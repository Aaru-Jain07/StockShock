/* STOCKSHOCK v18 strings: the New plan chooser. English and Hindi are written out; other languages fall back to English per key. */
(function () {
  if (!window.I18N) return;
  const en = {
    "np.h": "Start a new plan", "np.sub": "What do you want to pre-buy? Pick one and the planner opens ready for a place.",
    "np.fl": "Flight seats", "np.flP": "Pre-buy seat blocks on a route, from an Indian hub to any city.",
    "np.ho": "Hotel rooms", "np.hoP": "Pre-buy room nights in one city, by guest type.",
    "np.ex": "Experiences and transfers", "np.exP": "Tours, activities and airport transfers in one city.",
    "np.pf": "Several places, one budget", "np.pfP": "Split one rupee budget across up to 8 places.",
    "np.ra": "Find where to buy", "np.raP": "Scan every place and rank this week's best buys.",
  };
  const hi = {
    "np.h": "नई योजना शुरू करें", "np.sub": "आप पहले से क्या खरीदना चाहते हैं? एक चुनें, और प्लानर किसी जगह के लिए तैयार खुल जाएगा।",
    "np.fl": "फ़्लाइट सीटें", "np.flP": "किसी भारतीय हब से किसी भी शहर के रूट पर सीटों के ब्लॉक पहले से खरीदें।",
    "np.ho": "होटल के कमरे", "np.hoP": "एक शहर में मेहमान के प्रकार के हिसाब से कमरे की रातें पहले से खरीदें।",
    "np.ex": "अनुभव और ट्रांसफ़र", "np.exP": "एक शहर में टूर, गतिविधियाँ और एयरपोर्ट ट्रांसफ़र।",
    "np.pf": "कई जगहें, एक बजट", "np.pfP": "एक रुपये के बजट को 8 जगहों तक में बाँटें।",
    "np.ra": "कहाँ खरीदें, यह खोजें", "np.raP": "हर जगह को स्कैन करें और इस हफ़्ते की सबसे अच्छी खरीद को रैंक करें।",
  };
  I18N.extend({ en, hi });
})();
