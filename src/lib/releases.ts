export interface ReleaseNote {
  id: string
  date: string
  title: { en: string; hi: string }
  items: { en: string; hi: string }[]
}

/** Newest first. Bump the id of the first entry on every deploy. */
export const RELEASES: ReleaseNote[] = [
  {
    id: '2026-12-07-player',
    date: '2026-12-07',
    title: { en: "What's new", hi: 'नया क्या है' },
    items: [
      {
        en: 'A new video player is live: quality menu, subtitles on by default, playback speed, picture-in-picture, keyboard shortcuts and fullscreen — all styled to CineHindi.',
        hi: 'नया वीडियो प्लेयर लाइव है: क्वालिटी मेनू, डिफ़ॉल्ट सबटाइटल, प्लेबैक स्पीड, पिक्चर-इन-पिक्चर, कीबोर्ड शॉर्टकट और फुलस्क्रीन — CineHindi स्टाइल में।',
      },
    ],
  },
  {
    id: '2026-12-07-mobile',
    date: '2026-12-07',
    title: { en: "What's new", hi: 'नया क्या है' },
    items: [
      {
        en: 'Mobile now has a proper sidebar menu on every page — Browse, Sports, Search, My List, Leaderboard, Roadmap, About and Privacy are one tap away. No more footer-only pages.',
        hi: 'मोबाइल पर हर पेज पर साइडबार मेन्यू आ गया है — ब्राउज़, खेल, खोज, मेरी लिस्ट, लीडरबोर्ड, रोडमैप, परिचय और गोपनीयता बस एक टैप दूर।',
      },
      {
        en: 'Watch Now and Watch Trailer sit above the synopsis on phones, so you can start watching without scrolling through text.',
        hi: 'फोन पर Watch Now और Watch Trailer अब विवरण से ऊपर हैं — लंबा टेक्स्ट स्क्रॉल किए बिना तुरंत देखना शुरू करें।',
      },
      {
        en: 'XP finally works for embedded players: watch time now adds up across the day, streaks include it, and the leaderboard shows real ranks.',
        hi: 'एम्बेडेड प्लेयर पर XP अब काम करता है: पूरे दिन का समय जुड़ता है, स्ट्रीक में गिना जाता है और लीडरबोर्ड पर असली रैंक दिखती है।',
      },
      {
        en: 'Feedback stays linked to your account now — send it once and track its status on the roadmap under “Your requests”.',
        hi: 'फीडबैक अब आपके अकाउंट से जुड़ा रहता है — एक बार भेजें और रोडमैप पर “आपके अनुरोध” में स्थिति देखें।',
      },
    ],
  },
  {
    id: '2026-12-03-signin',
    date: '2026-12-03',
    title: { en: "What's new", hi: 'नया क्या है' },
    items: [
      {
        en: 'CineHindi is now members-only — sign in once and the doors stay open on every visit.',
        hi: 'CineHindi अब मेंबर्स-ओनली है — एक बार साइन इन करें और हर विज़िट पर एंट्री बनी रहेगी।',
      },
      {
        en: 'Why? A real account helps us count real movie lovers (not bots), so we know exactly how many people we are building for.',
        hi: 'क्यों? असली अकाउंट से हमें पता चलता है कि कितने असली सिनेमा-प्रेमी हमारे साथ हैं (बॉट्स नहीं) — और हम आपके लिए बेहतर बना सकते हैं।',
      },
      {
        en: 'It also makes your experience better — watchlist, history and resume points follow you on every device, every time.',
        hi: 'इससे आपका अनुभव भी बेहतर होता है — वॉचलिस्ट, हिस्ट्री और रिज़्यूम पॉइंट हर डिवाइस पर आपके साथ रहते हैं।',
      },
      {
        en: 'It takes seconds with email or Google, and your data stays private — always.',
        hi: 'ईमेल या Google से कुछ ही सेकंड में साइन इन करें — आपका डेटा हमेशा निजी रहेगा।',
      },
    ],
  },
  {
    id: '2026-11-30-feedback',
    date: '2026-11-30',
    title: { en: "What's new", hi: 'नया क्या है' },
    items: [
      {
        en: 'Tell us how we are doing — a quick 10-second feedback form is now on every page.',
        hi: 'बताइए हम कैसा कर रहे हैं — हर पेज पर 10 सेकंड का फीडबैक फॉर्म अब उपलब्ध है।',
      },
      {
        en: 'Sign in faster with Google, right from the login and signup pages.',
        hi: 'लॉगिन और साइनअप पेज से Google के साथ तेज़ी से साइन इन करें।',
      },
      {
        en: 'Search suggestions now show posters as you type.',
        hi: 'टाइप करते ही सर्च सुझाव पोस्टर के साथ दिखते हैं।',
      },
    ],
  },
]

export const CURRENT_RELEASE = RELEASES[0]

export const WHATS_NEW_SEEN_KEY = 'cinehindi:seen-release:v1'
export const WHATS_NEW_DISMISSED_EVENT = 'cinehindi:whats-new-dismissed'

export const isReleaseUnseen = (): boolean => {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(WHATS_NEW_SEEN_KEY) !== CURRENT_RELEASE.id
  } catch {
    return false
  }
}

export const markReleaseSeen = () => {
  try {
    window.localStorage.setItem(WHATS_NEW_SEEN_KEY, CURRENT_RELEASE.id)
  } catch {
    // Dismissal is best-effort; the release may show again next visit.
  }
}
