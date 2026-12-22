/* STOCKSHOCK v18/v19 strings: the New plan chooser and the ad's end-card walkthrough. English and Hindi are written out; other languages fall back to English per key. */
(function () {
  if (!window.I18N) return;
  const en = {
    "np.h": "Start a new plan", "np.sub": "What do you want to pre-buy? Pick one and the planner opens ready for a place.",
    "np.fl": "Flight seats", "np.flP": "Pre-buy seat blocks on a route, from an Indian hub to any city.",
    "np.ho": "Hotel rooms", "np.hoP": "Pre-buy room nights in one city, by guest type.",
    "np.ex": "Experiences and transfers", "np.exP": "Tours, activities and airport transfers in one city.",
    "np.pf": "Several places, one budget", "np.pfP": "Split one rupee budget across up to 8 places.",
    "np.ra": "Find where to buy", "np.raP": "Scan every place and rank this week's best buys.",
    "tour.url": "COMMAND CENTRE", "tour.sim": "Example · simulated demand",
    "tour.r1": "Search", "tour.r2": "Forecast", "tour.r3": "60 futures", "tour.r4": "Plan", "tour.r5": "Replay", "tour.r6": "Ledger",
    "tour.h1": "Type any place on earth", "tour.h2": "See demand before it comes", "tour.h3": "Test the plan on 60 futures",
    "tour.h4": "Get one plan: buy, lock or wait", "tour.h5": "Beat today's rule", "tour.h6": "Book it, sealed in the ledger",
    "tour.ready": "planned in under a second", "tour.band": "80% likely range, week by week", "tour.fut": "futures tested",
    "tour.okk": "fits", "tour.left": "leftover", "tour.sell": "sell-out",
    "tour.fl": "Flights", "tour.ho": "Hotels", "tour.ex": "Experiences", "tour.seats": "seats", "tour.rooms": "rooms",
    "tour.buy": "BUY", "tour.lock": "LOCK + LIVE", "tour.live": "LIVE ONLY",
    "tour.rule": "Today's rule", "tour.ss": "STOCKSHOCK", "tour.replay": "Goa, 2025–26 season replayed (simulated history)",
    "tour.block": "Block", "tour.booked": "BOOKED · ledger verified",
  };
  const hi = {
    "np.h": "नई योजना शुरू करें", "np.sub": "आप पहले से क्या खरीदना चाहते हैं? एक चुनें, और प्लानर किसी जगह के लिए तैयार खुल जाएगा।",
    "np.fl": "फ़्लाइट सीटें", "np.flP": "किसी भारतीय हब से किसी भी शहर के रूट पर सीटों के ब्लॉक पहले से खरीदें।",
    "np.ho": "होटल के कमरे", "np.hoP": "एक शहर में मेहमान के प्रकार के हिसाब से कमरे की रातें पहले से खरीदें।",
    "np.ex": "अनुभव और ट्रांसफ़र", "np.exP": "एक शहर में टूर, गतिविधियाँ और एयरपोर्ट ट्रांसफ़र।",
    "np.pf": "कई जगहें, एक बजट", "np.pfP": "एक रुपये के बजट को 8 जगहों तक में बाँटें।",
    "np.ra": "कहाँ खरीदें, यह खोजें", "np.raP": "हर जगह को स्कैन करें और इस हफ़्ते की सबसे अच्छी खरीद को रैंक करें।",
    "tour.url": "कमांड सेंटर", "tour.sim": "उदाहरण · सिम्युलेटेड माँग",
    "tour.r1": "खोज", "tour.r2": "पूर्वानुमान", "tour.r3": "60 भविष्य", "tour.r4": "योजना", "tour.r5": "रीप्ले", "tour.r6": "लेजर",
    "tour.h1": "धरती की कोई भी जगह लिखें", "tour.h2": "माँग आने से पहले देखें", "tour.h3": "योजना को 60 संभावित भविष्यों पर परखें",
    "tour.h4": "एक योजना: खरीदें, लॉक करें या रुकें", "tour.h5": "आज के नियम से आगे", "tour.h6": "बुक करें, लेजर में सील",
    "tour.ready": "एक सेकंड से कम में योजना", "tour.band": "हर हफ़्ते की 80% संभावित सीमा", "tour.fut": "भविष्य परखे गए",
    "tour.okk": "ठीक", "tour.left": "बचा हुआ", "tour.sell": "सब बिका",
    "tour.fl": "फ़्लाइट", "tour.ho": "होटल", "tour.ex": "अनुभव", "tour.seats": "सीटें", "tour.rooms": "कमरे",
    "tour.buy": "खरीदें", "tour.lock": "लॉक + लाइव", "tour.live": "सिर्फ़ लाइव",
    "tour.rule": "आज का नियम", "tour.ss": "STOCKSHOCK", "tour.replay": "गोवा, 2025–26 सीज़न का रीप्ले (सिम्युलेटेड इतिहास)",
    "tour.block": "ब्लॉक", "tour.booked": "बुक हुआ · लेजर सत्यापित",
  };
  I18N.extend({ en, hi });
})();
