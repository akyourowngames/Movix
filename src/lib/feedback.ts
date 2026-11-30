export const FEEDBACK_CATEGORY_IDS = [
  'player',
  'catalog',
  'subtitles',
  'search',
  'speed',
  'mobile',
  'downloads',
  'recommendations',
  'design',
  'bugs',
] as const

export type FeedbackCategoryId = (typeof FEEDBACK_CATEGORY_IDS)[number]

export const FEEDBACK_CATEGORIES: ReadonlyArray<{
  id: FeedbackCategoryId
  en: string
  hi: string
}> = [
  { id: 'player', en: 'Playback', hi: 'प्लेबैक' },
  { id: 'catalog', en: 'Content library', hi: 'कंटेंट लाइब्रेरी' },
  { id: 'subtitles', en: 'Subtitles', hi: 'सबटाइटल्स' },
  { id: 'search', en: 'Search', hi: 'खोज' },
  { id: 'speed', en: 'Speed', hi: 'गति' },
  { id: 'mobile', en: 'Mobile experience', hi: 'मोबाइल अनुभव' },
  { id: 'downloads', en: 'Downloads', hi: 'डाउनलोड' },
  { id: 'recommendations', en: 'Recommendations', hi: 'सुझाव' },
  { id: 'design', en: 'Design', hi: 'डिज़ाइन' },
  { id: 'bugs', en: 'Bugs', hi: 'बग्स' },
]

export const FEEDBACK_PROMPTED_KEY = 'cinehindi:feedback-prompted:v1'

export const FEEDBACK_LIMITS = {
  ratingMin: 1,
  ratingMax: 10,
  maxCategories: 6,
  textMax: 600,
  emailMax: 254,
  pathMax: 512,
} as const

const CATEGORY_SET = new Set<string>(FEEDBACK_CATEGORY_IDS)
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export interface NormalizedFeedback {
  rating: number
  categories: FeedbackCategoryId[]
  wants_next: string | null
  loves: string | null
  contact_email: string | null
  page_path: string | null
  guest_fingerprint: string | null
}

export type FeedbackNormalization =
  | { ok: true; data: NormalizedFeedback }
  | { ok: false; error: string }

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const cleanText = (value: unknown, max: number): string | null | undefined => {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > max) return undefined
  return trimmed
}

const cleanPath = (value: unknown): string | null | undefined => {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !value) return undefined
  let path = value
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path)
      path = `${url.pathname}${url.search}`
    } catch {
      return undefined
    }
  }
  if (!path.startsWith('/')) return undefined
  if (path.startsWith('/admin')) return null
  return path.slice(0, FEEDBACK_LIMITS.pathMax)
}

export const normalizeFeedback = (body: unknown): FeedbackNormalization => {
  const record = asRecord(body)
  if (!record) return { ok: false, error: 'invalid_body' }

  const rating = Number(record.rating)
  if (
    !Number.isInteger(rating) ||
    rating < FEEDBACK_LIMITS.ratingMin ||
    rating > FEEDBACK_LIMITS.ratingMax
  ) {
    return { ok: false, error: 'invalid_rating' }
  }

  const rawCategories = record.categories ?? []
  if (!Array.isArray(rawCategories) || rawCategories.length > FEEDBACK_LIMITS.maxCategories) {
    return { ok: false, error: 'invalid_categories' }
  }
  const categories: FeedbackCategoryId[] = []
  for (const value of rawCategories) {
    if (typeof value !== 'string' || !CATEGORY_SET.has(value)) {
      return { ok: false, error: 'invalid_categories' }
    }
    if (!categories.includes(value as FeedbackCategoryId)) {
      categories.push(value as FeedbackCategoryId)
    }
  }

  const wantsNext = cleanText(record.wants_next, FEEDBACK_LIMITS.textMax)
  const loves = cleanText(record.loves, FEEDBACK_LIMITS.textMax)
  if (wantsNext === undefined || loves === undefined) {
    return { ok: false, error: 'invalid_text' }
  }

  const rawEmail = cleanText(record.contact_email, FEEDBACK_LIMITS.emailMax)
  if (rawEmail === undefined) return { ok: false, error: 'invalid_email' }
  if (rawEmail && !EMAIL_PATTERN.test(rawEmail)) {
    return { ok: false, error: 'invalid_email' }
  }

  const pagePath = cleanPath(record.page_path)
  if (pagePath === undefined) return { ok: false, error: 'invalid_path' }

  let guestFingerprint: string | null = null
  if (record.guest_fingerprint !== undefined && record.guest_fingerprint !== null) {
    if (typeof record.guest_fingerprint !== 'string' || !UUID_PATTERN.test(record.guest_fingerprint)) {
      return { ok: false, error: 'invalid_fingerprint' }
    }
    guestFingerprint = record.guest_fingerprint.toLowerCase()
  }

  return {
    ok: true,
    data: {
      rating,
      categories,
      wants_next: wantsNext,
      loves,
      contact_email: rawEmail,
      page_path: pagePath,
      guest_fingerprint: guestFingerprint,
    },
  }
}
