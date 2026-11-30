export interface ReleaseNote {
  id: string
  date: string
  title: { en: string; hi: string }
  items: { en: string; hi: string }[]
}

/** Newest first. Bump the id of the first entry on every deploy. */
export const RELEASES: ReleaseNote[] = [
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
