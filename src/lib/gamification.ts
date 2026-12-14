/**
 * Pure gamification rules shared by the UI and the SQL functions.
 * Keep the constants in sync with supabase/migrations/20261201000000_gamification.sql.
 * XP is never computed from client-claimed values; these helpers mirror the
 * server-side accrual so tests can pin the boundaries.
 */

export const XP_SECONDS_PER_POINT = 120
export const PRESENCE_XP_SECONDS_PER_POINT = 60
export const MAX_BEAT_CREDIT_SECONDS = 120
export const PRESENCE_MAX_BEAT_CREDIT_SECONDS = 60
export const HEARTBEAT_MIN_GAP_SECONDS = 8
export const HEARTBEAT_REGRESSION_TOLERANCE_SECONDS = 8
export const COMPLETION_RATIO = 0.9
export const DAILY_XP_CAP = 240
export const PRESENCE_DAILY_XP_CAP = 120
export const PRESENCE_DAILY_CREDIT_CAP_SECONDS = 7200
export const DAILY_CREDIT_CAP_SECONDS = 28800
export const HEARTBEAT_CADENCE_MS = 30_000
export const PRESENCE_HEARTBEAT_CADENCE_MS = 60_000
export const MIN_STREAK_SECONDS = 60

/** Window event carrying each heartbeat's HeartbeatResponse so XP/streak UI updates live. */
export const WATCH_XP_EVENT = 'movix:xp-beat'

export type MediaKind = 'movie' | 'tv'
export type Verification = 'hls' | 'iframe_presence'

// Levels ---------------------------------------------------------------------
// level = floor(sqrt(xp / 60)) + 1  ->  L2 at 60 XP (2 h), L3 at 240, L5 at 960

export const levelForXp = (xp: number): number => {
  const safe = Number.isFinite(xp) && xp > 0 ? xp : 0
  return Math.floor(Math.sqrt(safe / 60)) + 1
}

/** Cumulative XP required to reach the given level. */
export const xpForLevel = (level: number): number => {
  const safe = Math.max(1, Math.floor(level))
  return 60 * (safe - 1) * (safe - 1)
}

export const xpIntoLevel = (xp: number): number => {
  const safe = Math.max(0, Math.floor(xp))
  return safe - xpForLevel(levelForXp(safe))
}

export const xpSpanForLevel = (xp: number): number => {
  const level = levelForXp(xp)
  return xpForLevel(level + 1) - xpForLevel(level)
}

export const levelProgress = (xp: number): number => {
  const span = xpSpanForLevel(xp)
  if (span <= 0) return 0
  return Math.min(1, Math.max(0, xpIntoLevel(xp) / span))
}

export const nextLevelXp = (xp: number): number => xpForLevel(levelForXp(xp) + 1)

export type LevelTier = 'bronze' | 'silver' | 'gold' | 'crimson' | 'prism'

export const LEVEL_TITLES: ReadonlyArray<{ level: number; en: string; hi: string }> = [
  { level: 1, en: 'Movie Buff', hi: 'मूवी बफ़' },
  { level: 5, en: 'Cinephile', hi: 'सिनेफाइल' },
  { level: 10, en: 'Film Fanatic', hi: 'फिल्म फैनैटिक' },
  { level: 15, en: 'Screen Sage', hi: 'स्क्रीन सेज' },
  { level: 20, en: 'Binge Master', hi: 'बिंज मास्टर' },
  { level: 30, en: 'Silver Legend', hi: 'सिल्वर लेजेंड' },
  { level: 40, en: 'Golden Icon', hi: 'गोल्डन आइकन' },
  { level: 50, en: 'Prism Star', hi: 'प्रिज़्म स्टार' },
]

export const levelTitle = (level: number): { en: string; hi: string } => {
  let current = LEVEL_TITLES[0]
  for (const entry of LEVEL_TITLES) {
    if (entry.level <= level) current = entry
  }
  return { en: current.en, hi: current.hi }
}

export const levelTier = (level: number): LevelTier => {
  if (level < 5) return 'bronze'
  if (level < 10) return 'silver'
  if (level < 20) return 'gold'
  if (level < 30) return 'crimson'
  return 'prism'
}

export const levelRingClass = (tier: LevelTier): string => {
  switch (tier) {
    case 'bronze':
      return 'ring-2 ring-amber-700/60 ring-offset-2 ring-offset-background'
    case 'silver':
      return 'ring-2 ring-zinc-300/60 ring-offset-2 ring-offset-background'
    case 'gold':
      return 'ring-2 ring-primary/70 ring-offset-2 ring-offset-background'
    case 'crimson':
      return 'ring-2 ring-accent/70 ring-offset-2 ring-offset-background'
    case 'prism':
    default:
      return 'ring-2 ring-fuchsia-400/70 ring-offset-2 ring-offset-background'
  }
}

// Credit accrual (mirror of the SQL heartbeat steps) -------------------------

export interface AccrualInput {
  wallDeltaSeconds: number
  positionDeltaSeconds: number
  creditedSeconds: number
  runtimeSeconds: number
  elapsedSinceStartSeconds: number
  /** Verified: remaining daily secondary cap. Presence: min(session, daily) remaining. */
  remainingDailySeconds: number
  presence: boolean
  maxBeatCreditSeconds?: number
  presenceMaxBeatCreditSeconds?: number
}

export type AccrualReason = 'credited' | 'too_soon' | 'regressed' | 'capped'

export interface AccrualResult {
  credit: number
  reason: AccrualReason
}

export const accrueCredit = (input: AccrualInput): AccrualResult => {
  const wall = Math.floor(Math.max(0, input.wallDeltaSeconds))

  if (wall < HEARTBEAT_MIN_GAP_SECONDS) {
    return { credit: 0, reason: 'too_soon' }
  }
  if (!input.presence && input.positionDeltaSeconds < -HEARTBEAT_REGRESSION_TOLERANCE_SECONDS) {
    return { credit: 0, reason: 'regressed' }
  }

  const beatCap = input.presence
    ? input.presenceMaxBeatCreditSeconds ?? PRESENCE_MAX_BEAT_CREDIT_SECONDS
    : input.maxBeatCreditSeconds ?? MAX_BEAT_CREDIT_SECONDS

  let credit = input.presence
    ? Math.min(wall, beatCap)
    : Math.min(wall, Math.max(input.positionDeltaSeconds, 0), beatCap)

  credit = Math.min(
    credit,
    Math.max(0, Math.floor(input.elapsedSinceStartSeconds) - input.creditedSeconds),
    input.runtimeSeconds - input.creditedSeconds
  )
  credit = Math.min(credit, Math.max(0, input.remainingDailySeconds))
  credit = Math.max(0, Math.floor(credit))

  return { credit, reason: credit > 0 ? 'credited' : 'capped' }
}

export const xpFromCreditedSeconds = (
  seconds: number,
  secondsPerPoint: number = XP_SECONDS_PER_POINT
): number => Math.floor(Math.max(0, seconds) / Math.max(1, secondsPerPoint))

export const nextXpChunks = (
  creditedSeconds: number,
  alreadyAwarded: number,
  secondsPerPoint: number = XP_SECONDS_PER_POINT
): number => {
  const target = Math.floor(Math.max(0, creditedSeconds) / Math.max(1, secondsPerPoint))
  return Math.max(0, target - Math.max(0, alreadyAwarded))
}

export const isCompletionReached = (
  creditedSeconds: number,
  runtimeSeconds: number,
  ratio: number = COMPLETION_RATIO
): boolean => creditedSeconds >= Math.ceil(runtimeSeconds * ratio)

// IST day / streak math ------------------------------------------------------

const istDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Calendar date in IST as YYYY-MM-DD. Never use toISOString for this. */
export const istDayKey = (date: Date): string => {
  const parts = istDayFormatter.formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970'
  const month = parts.find((part) => part.type === 'month')?.value ?? '01'
  const day = parts.find((part) => part.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export const addDaysToDayKey = (dayKey: string, delta: number): string => {
  const [year, month, day] = dayKey.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, (month || 1) - 1, day || 1) + delta * 86_400_000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** UTC instant of Monday 00:00 IST of the week containing `date`. */
export const istWeekStartUtc = (date: Date): Date => {
  const [year, month, day] = istDayKey(date).split('-').map(Number)
  const istMidnightUtc = Date.UTC(year, (month || 1) - 1, day || 1) - 330 * 60_000
  const weekday = new Date(Date.UTC(year, (month || 1) - 1, day || 1)).getUTCDay()
  const daysSinceMonday = (weekday + 6) % 7
  return new Date(istMidnightUtc - daysSinceMonday * 86_400_000)
}

export interface StreakState {
  currentStreak: number
  longestStreak: number
  lastWatchDate: string | null
}

export interface StreakUpdate {
  state: StreakState
  incremented: boolean
}

export const streakAfterWatchDay = (state: StreakState, dayKey: string): StreakUpdate => {
  if (state.lastWatchDate === dayKey) {
    return { state, incremented: false }
  }
  const next =
    state.lastWatchDate === addDaysToDayKey(dayKey, -1) ? state.currentStreak + 1 : 1
  return {
    state: {
      currentStreak: next,
      longestStreak: Math.max(state.longestStreak, next),
      lastWatchDate: dayKey,
    },
    incremented: true,
  }
}

export const isStreakAliveToday = (state: StreakState, dayKey: string): boolean =>
  state.lastWatchDate === dayKey || state.lastWatchDate === addDaysToDayKey(dayKey, -1)

// Payload validation ---------------------------------------------------------

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const toInteger = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) ? value : null

const cleanString = (value: unknown, maxLength: number): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().slice(0, maxLength)
  return trimmed ? trimmed : null
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value)

export interface SessionStartPayload {
  mediaType: MediaKind
  tmdbId: number
  season: number | null
  episode: number | null
  title: string | null
  posterPath: string | null
  server: string | null
  verification: Verification
}

export const parseSessionStartBody = (raw: unknown): ParseResult<SessionStartPayload> => {
  const body = asRecord(raw)
  if (!body) return { ok: false, error: 'invalid_request' }

  const mediaType = body.media_type
  if (mediaType !== 'movie' && mediaType !== 'tv') {
    return { ok: false, error: 'invalid_request' }
  }

  const tmdbId = toInteger(body.tmdb_id)
  if (tmdbId === null || tmdbId <= 0 || tmdbId > 999_999_999) {
    return { ok: false, error: 'invalid_request' }
  }

  const verificationRaw = body.verification
  if (
    verificationRaw !== undefined &&
    verificationRaw !== 'hls' &&
    verificationRaw !== 'iframe_presence'
  ) {
    return { ok: false, error: 'invalid_request' }
  }
  const verification: Verification =
    verificationRaw === 'iframe_presence' ? 'iframe_presence' : 'hls'

  let season: number | null = null
  let episode: number | null = null
  if (mediaType === 'tv') {
    season = toInteger(body.season)
    episode = toInteger(body.episode)
    if (season === null || episode === null || season < 1 || episode < 1) {
      return { ok: false, error: 'invalid_request' }
    }
  }

  return {
    ok: true,
    value: {
      mediaType,
      tmdbId,
      season,
      episode,
      title: cleanString(body.title, 300),
      posterPath: cleanString(body.poster_path, 200),
      server: cleanString(body.server, 40),
      verification,
    },
  }
}

export interface HeartbeatPayload {
  sessionId: string
  positionSeconds: number
}

export const parseHeartbeatBody = (raw: unknown): ParseResult<HeartbeatPayload> => {
  const body = asRecord(raw)
  if (!body) return { ok: false, error: 'invalid_request' }

  if (!isUuid(body.session_id)) return { ok: false, error: 'invalid_request' }

  const position = body.position_seconds
  if (
    typeof position !== 'number' ||
    !Number.isFinite(position) ||
    position < 0 ||
    position > 86400
  ) {
    return { ok: false, error: 'invalid_request' }
  }

  return { ok: true, value: { sessionId: body.session_id, positionSeconds: position } }
}

export const SESSION_END_REASONS = [
  'pause',
  'unmount',
  'pagehide',
  'switched_source',
  'ended',
  'user',
] as const

export type SessionEndReason = (typeof SESSION_END_REASONS)[number]

export interface EndPayload {
  sessionId: string
  reason: SessionEndReason
}

export const parseEndBody = (raw: unknown): ParseResult<EndPayload> => {
  const body = asRecord(raw)
  if (!body) return { ok: false, error: 'invalid_request' }
  if (!isUuid(body.session_id)) return { ok: false, error: 'invalid_request' }

  const reason = (SESSION_END_REASONS as readonly string[]).includes(body.reason as string)
    ? (body.reason as SessionEndReason)
    : 'user'

  return { ok: true, value: { sessionId: body.session_id, reason } }
}

export const sanitizeRuntimeSeconds = (value: unknown, fallback = 5400): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(14400, Math.max(120, Math.round(value)))
}

export const clampLeaderboardLimit = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 50
  return Math.min(100, Math.max(1, Math.floor(value)))
}

export type LeaderboardScope = 'weekly' | 'all'

export const isValidScope = (value: unknown): value is LeaderboardScope =>
  value === 'weekly' || value === 'all'

/** Map Postgres RPC error messages (errcode or exception text) to HTTP. */
export const GAMIFICATION_ERRORS: Record<string, { status: number; error: string }> = {
  not_authenticated: { status: 401, error: 'auth_required' },
  invalid_session: { status: 404, error: 'session_not_found' },
  session_rate_limited: { status: 429, error: 'rate_limited' },
  rate_limited: { status: 429, error: 'rate_limited' },
  invalid_media_type: { status: 400, error: 'invalid_request' },
  invalid_tmdb_id: { status: 400, error: 'invalid_request' },
  invalid_episode_context: { status: 400, error: 'invalid_request' },
  invalid_verification: { status: 400, error: 'invalid_request' },
  invalid_position: { status: 400, error: 'invalid_request' },
  invalid_scope: { status: 400, error: 'invalid_request' },
}

// RPC response shapes (as returned by the SQL functions) ---------------------

export interface AchievementView {
  slug: string
  category: 'titles' | 'streak'
  threshold: number
  title: string
  title_hi: string
  description: string
  description_hi: string
  badge_icon: string
  accent: 'gold' | 'crimson' | 'teal' | 'violet'
  xp_reward: number
  unlocked: boolean
  unlocked_at: string | null
  progress: number
}

export interface GamificationProfile {
  ok: boolean
  xp: number
  level: number
  level_start_xp: number
  next_level_xp: number
  total_credited_seconds: number
  current_streak: number
  longest_streak: number
  last_watch_date: string | null
  watched_today: boolean
  daily_credited_seconds: number
  daily_cap_seconds: number
  weekly_xp: number
  titles_completed: number
  leaderboard_opt_in: boolean
  achievements: AchievementView[]
}

export interface HeartbeatResponse {
  ok: boolean
  session_expired?: boolean
  ignored?: 'too_soon' | 'regressed'
  credit_added?: number
  credited_seconds?: number
  runtime_seconds?: number
  xp_awarded?: number
  xp?: number
  xp_gained?: number
  level?: number
  level_up?: { from: number; to: number } | null
  next_level_xp?: number
  current_streak?: number
  longest_streak?: number
  streak_incremented?: boolean
  titles_completed?: number
  title_completed?: boolean
  achievements_unlocked?: Array<{ slug: string; title: string; title_hi: string; xp_reward: number }>
  daily_credited_seconds?: number
  daily_cap_seconds?: number
}

export interface LeaderboardEntry {
  rank: number
  user_id: string
  display_name: string
  avatar_url: string | null
  xp: number
  current_streak: number
}

export interface LeaderboardPayload {
  ok: boolean
  scope: LeaderboardScope
  week_start: string
  generated_at: string
  total_shown: number
  rows: LeaderboardEntry[]
  me: { rank: number; xp: number } | null
  viewer_signed_in: boolean
  division: number
  division_count: number
  division_size: number
  your_division: number | null
}
