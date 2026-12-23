/* STOCKSHOCK v16 strings: the BriefReady-style console shell, the judge demo, the user guide and the status page.
   English and Hindi are written out; every other language falls back to English per missing key (i18n.js). */
(function () {
  if (!window.I18N) return;
  const en = {
    "hero.judge": "Judges: 1-click demo + 2-minute tour", "hero.guide": "User guide",
    "ft.guide": "User guide", "ft.status": "System status", "ft.demo": "1-click demo", "ft.replay": "Replay the ad",
    "sh.pal": "search a city, a module or an action", "sh.tour": "Guided tour", "sh.keys": "Shortcuts",
    "sh.new": "New plan", "sh.board": "Board", "sh.filter": "Filter places…", "sh.places": "Today's places",
    "sh.note": "Booking history is simulated (TBO's is not public); cities, airports, distances and today's FX are real.",
    "sh.activity": "Activity", "sh.ins": "Insights", "sh.bell": "Alerts", "sh.bellNone": "Nothing needs you right now.",
    "sh.k1": "tabs", "sh.k2": "search", "sh.k3": "command menu", "sh.k4": "move", "sh.k5": "evidence", "sh.k6": "all shortcuts", "sh.k7": "close",
    "sh.loaded": "loaded in", "sh.boardH": "Board: every place by today's score",
    "si.judge": "▶ 1-click judge demo", "si.judgeNote": "Opens the shared demo account and the guided tour. No sign-up; no alerts are sent.",
    "tour.sideH": "Today's places", "tour.palH": "The command menu", "tour.guideH": "Help is always one click away",
    "tour.pal": "Ctrl/⌘ K opens the command menu: type a city, a module or an action and press Enter.",
    "tour.side": "Today's places, best opportunity first. Click one to plan stock there.",
    "tour.tabs": "Ten modules as tabs. Keys 1 to 9 and 0 jump straight to them.",
    "tour.dock": "Volt lives here: ask in any language by text or voice, and see what happened in Activity.",
    "tour.guide": "The user guide explains every screen. The tour can be replayed from ▶ any time."
  };
  const hi = {
    "hero.judge": "जजों के लिए: 1-क्लिक डेमो + 2 मिनट का टूर", "hero.guide": "यूज़र गाइड",
    "ft.guide": "यूज़र गाइड", "ft.status": "सिस्टम स्टेटस", "ft.demo": "1-क्लिक डेमो", "ft.replay": "विज्ञापन फिर से चलाएँ",
    "sh.pal": "शहर, मॉड्यूल या काम खोजें", "sh.tour": "गाइडेड टूर", "sh.keys": "शॉर्टकट",
    "sh.new": "नया प्लान", "sh.board": "बोर्ड", "sh.filter": "जगहें छाँटें…", "sh.places": "आज की जगहें",
    "sh.note": "बुकिंग इतिहास सिम्युलेटेड है (TBO का सार्वजनिक नहीं है); शहर, हवाई अड्डे, दूरी और आज का FX असली हैं।",
    "sh.activity": "गतिविधि", "sh.ins": "इनसाइट्स", "sh.bell": "अलर्ट", "sh.bellNone": "अभी कुछ भी आपका इंतज़ार नहीं कर रहा।",
    "sh.k1": "टैब", "sh.k2": "खोज", "sh.k3": "कमांड मेनू", "sh.k4": "ऊपर-नीचे", "sh.k5": "सबूत", "sh.k6": "सभी शॉर्टकट", "sh.k7": "बंद",
    "sh.loaded": "लोड हुआ", "sh.boardH": "बोर्ड: आज के स्कोर से हर जगह",
    "tour.sideH": "आज की जगहें", "tour.palH": "कमांड मेनू", "tour.guideH": "मदद हमेशा एक क्लिक पर",
    "tour.pal": "Ctrl/⌘ K कमांड मेनू खोलता है: शहर, मॉड्यूल या काम लिखें और Enter दबाएँ।",
    "tour.side": "आज की जगहें, सबसे अच्छा मौका सबसे ऊपर। वहाँ स्टॉक प्लान करने के लिए किसी पर क्लिक करें।",
    "tour.guide": "यूज़र गाइड हर स्क्रीन समझाता है। टूर ▶ से कभी भी फिर चलाएँ।",
    "si.judge": "▶ 1-क्लिक जज डेमो", "si.judgeNote": "साझा डेमो खाता और गाइडेड टूर खोलता है। साइन-अप नहीं; कोई अलर्ट नहीं भेजा जाता।"
  };
  I18N.extend({ en, hi });
})();
