export type AnnouncementAudience = 'all' | 'users'

export interface Announcement {
  id: number
  title: string
  title_hi: string | null
  body: string
  body_hi: string | null
  audience: AnnouncementAudience
  starts_at: string
  ends_at: string | null
  pinned: boolean
  version: number
  created_at: string
}

export interface AnnouncementList {
  items: Announcement[]
}

export interface AnnouncementAdminRow extends Announcement {
  user_ids: string[]
  target_count: number
  total_users: number
}

export interface AnnouncementAdminList {
  items: AnnouncementAdminRow[]
}

export interface AnnouncementAdminUser {
  id: string
  email: string
  display_name: string | null
  avatar_url: string | null
  created_at: string
}

export type AnnouncementAudienceOption = 'all' | 'users'

const USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/
const LOCAL_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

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

const parseLocalDateTime = (value: unknown): string | null | undefined => {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return null
  if (ISO_DATETIME_PATTERN.test(trimmed)) return trimmed
  if (!LOCAL_DATETIME_PATTERN.test(trimmed)) return undefined
  const normalized = trimmed.length === 16 ? `${trimmed}:00` : trimmed
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return undefined
  return date.toISOString()
}

export interface NormalizedAnnouncementInput {
  title: string
  title_hi: string | null
  body: string
  body_hi: string | null
  audience: AnnouncementAudienceOption
  user_ids: string[]
  pinned: boolean
  starts_at: string | null
  ends_at: string | null
}

export type AnnouncementNormalization =
  | { ok: true; data: NormalizedAnnouncementInput }
  | { ok: false; error: string }

export const normalizeAnnouncementInput = (
  record: Record<string, unknown>,
  options: { id?: number } = {}
): AnnouncementNormalization => {
  const title = cleanText(record.title, 120)
  const titleHi = cleanText(record.title_hi, 120)
  const body = cleanText(record.body, 4000)
  const bodyHi = cleanText(record.body_hi, 4000)
  if (title === undefined || titleHi === undefined || body === undefined || bodyHi === undefined) {
    return { ok: false, error: 'invalid_text' }
  }
  if (title === null || title.length < 4) return { ok: false, error: 'invalid_title' }
  if (titleHi !== null && titleHi.length < 2) return { ok: false, error: 'invalid_title' }
  if (body === null) return { ok: false, error: 'invalid_body' }

  const rawAudience = record.audience === undefined ? 'all' : record.audience
  if (rawAudience !== 'all' && rawAudience !== 'users') {
    return { ok: false, error: 'invalid_audience' }
  }
  const audience = rawAudience as AnnouncementAudienceOption

  const rawIds = record.user_ids ?? []
  if (!Array.isArray(rawIds)) return { ok: false, error: 'invalid_user_ids' }
  const user_ids: string[] = []
  for (const value of rawIds) {
    if (typeof value !== 'string' || !USER_ID_PATTERN.test(value)) {
      return { ok: false, error: 'invalid_user_ids' }
    }
    const id = value.toLowerCase()
    if (!user_ids.includes(id)) user_ids.push(id)
  }
  if (audience === 'users' && user_ids.length === 0) {
    return { ok: false, error: 'invalid_user_ids' }
  }
  if (user_ids.length > 500) return { ok: false, error: 'invalid_user_ids' }

  const pinned = Boolean(record.pinned)

  const startsAt = parseLocalDateTime(record.starts_at ?? '')
  if (startsAt === undefined) return { ok: false, error: 'invalid_start' }
  const endsAt = parseLocalDateTime(record.ends_at ?? '')
  if (endsAt === undefined) return { ok: false, error: 'invalid_end' }
  if (startsAt && endsAt && endsAt <= startsAt) {
    return { ok: false, error: 'invalid_window' }
  }

  if (options.id !== undefined) {
    if (!Number.isInteger(options.id) || options.id <= 0) {
      return { ok: false, error: 'invalid_id' }
    }
  }

  return {
    ok: true,
    data: {
      title,
      title_hi: titleHi,
      body,
      body_hi: bodyHi,
      audience,
      user_ids: audience === 'all' ? [] : user_ids,
      pinned,
      starts_at: startsAt,
      ends_at: endsAt,
    },
  }
}

export const normalizeAnnouncementAdminCreate = (
  body: unknown
): AnnouncementNormalization => {
  const record = asRecord(body)
  if (!record) return { ok: false, error: 'invalid_body' }
  return normalizeAnnouncementInput(record)
}

export interface NormalizedAnnouncementUpdate extends NormalizedAnnouncementInput {
  id: number
  bump_version: boolean
}

export type AnnouncementUpdateNormalization =
  | { ok: true; data: NormalizedAnnouncementUpdate }
  | { ok: false; error: string }

export const normalizeAnnouncementAdminUpdate = (
  body: unknown
): AnnouncementUpdateNormalization => {
  const record = asRecord(body)
  if (!record) return { ok: false, error: 'invalid_body' }

  const id = Number(record.id)
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'invalid_id' }

  const base = normalizeAnnouncementInput(record, { id })
  if (!base.ok) return base

  return {
    ok: true,
    data: { ...base.data, id, bump_version: Boolean(record.bump_version) },
  }
}

export interface NormalizedAnnouncementDelete {
  id: number
}

export type AnnouncementDeleteNormalization =
  | { ok: true; data: NormalizedAnnouncementDelete }
  | { ok: false; error: string }

export const normalizeAnnouncementAdminDelete = (
  body: unknown
): AnnouncementDeleteNormalization => {
  const record = asRecord(body)
  if (!record) return { ok: false, error: 'invalid_body' }
  const id = Number(record.id)
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'invalid_id' }
  return { ok: true, data: { id } }
}

export interface AnnouncementDraft {
  title: string
  title_hi: string
  body: string
  body_hi: string
  audience: AnnouncementAudienceOption
  user_ids: string[]
  pinned: boolean
  starts_at: string
  ends_at: string
}

export const parseAdminAnnouncements = (data: unknown): AnnouncementAdminRow[] => {
  const items = asRecord(data)?.items
  return Array.isArray(items) ? (items.filter(Boolean) as AnnouncementAdminRow[]) : []
}

export const parseAdminUsers = (data: unknown): AnnouncementAdminUser[] => {
  const users = asRecord(data)?.users
  return Array.isArray(users) ? (users.filter(Boolean) as AnnouncementAdminUser[]) : []
}