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

export const FEEDBACK_STATUSES = [
  'new',
  'reviewing',
  'planned',
  'in_progress',
  'shipped',
  'not_planned',
] as const

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]

export const FEEDBACK_STATUS_META: Record<
  FeedbackStatus,
  { en: string; hi: string; tone: string }
> = {
  new: { en: 'New', hi: 'नया', tone: 'border-white/15 bg-white/[0.04] text-white/70' },
  reviewing: { en: 'Reviewing', hi: 'समीक्षा में', tone: 'border-sky-400/30 bg-sky-950/30 text-sky-200' },
  planned: { en: 'Planned', hi: 'नियोजित', tone: 'border-primary/40 bg-primary/10 text-primary' },
  in_progress: {
    en: 'In progress',
    hi: 'काम चल रहा है',
    tone: 'border-blue-400/30 bg-blue-950/30 text-blue-200',
  },
  shipped: {
    en: 'Shipped',
    hi: 'रिलीज़ हो गया',
    tone: 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200',
  },
  not_planned: {
    en: 'Not planned',
    hi: 'योजना में नहीं',
    tone: 'border-white/10 bg-white/[0.02] text-white/45',
  },
}

export const isFeedbackStatus = (value: unknown): value is FeedbackStatus =>
  typeof value === 'string' && (FEEDBACK_STATUSES as readonly string[]).includes(value)

const CATEGORY_SET = new Set<string>(FEEDBACK_CATEGORY_IDS)
export const UUID_PATTERN =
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

export interface NormalizedRoadmapVote {
  id: number
  fingerprint: string | null
}

export type RoadmapVoteNormalization =
  | { ok: true; data: NormalizedRoadmapVote }
  | { ok: false; error: string }

export const normalizeRoadmapVote = (body: unknown): RoadmapVoteNormalization => {
  const record = asRecord(body)
  if (!record) return { ok: false, error: 'invalid_body' }

  const id = Number(record.id)
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'invalid_id' }

  let fingerprint: string | null = null
  if (record.guest_fingerprint !== undefined && record.guest_fingerprint !== null) {
    if (
      typeof record.guest_fingerprint !== 'string' ||
      !UUID_PATTERN.test(record.guest_fingerprint)
    ) {
      return { ok: false, error: 'invalid_fingerprint' }
    }
    fingerprint = record.guest_fingerprint.toLowerCase()
  }

  return { ok: true, data: { id, fingerprint } }
}

export interface NormalizedAdminUpdate {
  id: number
  status: FeedbackStatus
  public_title: string | null
  public_title_hi: string | null
  public_note: string | null
  is_public: boolean
  release_id: string | null
}

export type AdminUpdateNormalization =
  | { ok: true; data: NormalizedAdminUpdate }
  | { ok: false; error: string }

const RELEASE_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{2,63}$/

export const normalizeAdminFeedbackUpdate = (body: unknown): AdminUpdateNormalization => {
  const record = asRecord(body)
  if (!record) return { ok: false, error: 'invalid_body' }

  const id = Number(record.id)
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'invalid_id' }

  if (!isFeedbackStatus(record.status)) return { ok: false, error: 'invalid_status' }
  const status = record.status

  const title = cleanText(record.public_title, 120)
  const titleHi = cleanText(record.public_title_hi, 120)
  const note = cleanText(record.public_note, 400)
  if (title === undefined || titleHi === undefined || note === undefined) {
    return { ok: false, error: 'invalid_public_text' }
  }
  if (title !== null && title.length < 4) return { ok: false, error: 'invalid_public_title' }
  if (titleHi !== null && titleHi.length < 2) return { ok: false, error: 'invalid_public_title' }

  const isPublic = Boolean(record.is_public)
  const publishable = status === 'planned' || status === 'in_progress' || status === 'shipped'
  if (isPublic && (!publishable || !title)) {
    return { ok: false, error: 'invalid_public_title' }
  }

  let releaseId: string | null = null
  if (record.release_id !== undefined && record.release_id !== null && record.release_id !== '') {
    if (typeof record.release_id !== 'string' || !RELEASE_ID_PATTERN.test(record.release_id.trim())) {
      return { ok: false, error: 'invalid_release_id' }
    }
    releaseId = record.release_id.trim()
  }

  return {
    ok: true,
    data: {
      id,
      status,
      public_title: title,
      public_title_hi: titleHi,
      public_note: note,
      is_public: isPublic && publishable,
      release_id: releaseId,
    },
  }
}
