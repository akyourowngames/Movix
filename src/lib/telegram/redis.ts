import { Redis } from '@upstash/redis'
import { Ratelimit } from '@upstash/ratelimit'
import type { SearchDecision } from './match.ts'

export const SEARCH_CACHE_TTL_SECONDS = 10 * 60
export const INLINE_CACHE_TTL_SECONDS = 5 * 60
export const SEARCH_RATE_LIMIT = 20
export const SEARCH_RATE_WINDOW_SECONDS = 60
export const MISSING_WINDOW_MS = 30 * 24 * 60 * 60 * 1000

const KEYS = {
  searchCache: (query: string) => `tg:search:cache:${query}`,
  inlineCache: (query: string) => `tg:inline:cache:${query}`,
  missing: 'tg:missing',
  missingCounts: (day: string) => `tg:missing:day:${day}`,
  channelRecent: 'tg:channel:recent',
  channelLock: (day: string) => `tg:channel:lock:${day}`,
  releaseDay: (day: string) => `tg:channel:releases:${day}`,
  releaseClaim: (slug: string) => `tg:channel:release:claim:${slug}`,
  stats: (metric: string, day: string) => `tg:stats:${metric}:${day}`,
  statsTotal: (metric: string) => `tg:stats:${metric}:total`,
  rateLimit: 'tg:search:ratelimit',
} as const

export type StatMetric = 'searches' | 'cards' | 'watch' | 'download' | 'releases'

export interface TelegramStats {
  day: string
  searchesToday: number
  cardsSent: number
  cardsSentToday: number
  watchClicks: number
  watchClicksToday: number
  downloadClicks: number
  downloadClicksToday: number
}

export interface MissingQueryEntry {
  query: string
  count: number
  lastSeen: number
}

type GlobalWithRedis = typeof globalThis & {
  __tgRedis?: Redis | null
  __tgRatelimit?: Ratelimit | null
}

const globalStore = globalThis as GlobalWithRedis

const resolveRestCredentials = (): { url: string; token: string } | null => {
  const explicitUrl = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim()
  const explicitToken = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.REDIS_TOKEN ||
    ''
  ).trim()

  if (explicitUrl && explicitToken) {
    return { url: explicitUrl.replace(/\/+$/, ''), token: explicitToken }
  }

  const raw = (process.env.REDIS_URL || '').trim()
  if (!raw) return null

  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw)
      const token =
        decodeURIComponent(parsed.password || '') ||
        parsed.searchParams.get('token') ||
        explicitToken
      parsed.username = ''
      parsed.password = ''
      parsed.searchParams.delete('token')
      if (!token) return null
      return { url: parsed.toString().replace(/\/+$/, ''), token }
    } catch {
      return null
    }
  }

  return null
}

export const isRedisConfigured = (): boolean => Boolean(resolveRestCredentials())

export const getRedis = (): Redis | null => {
  if (globalStore.__tgRedis !== undefined) return globalStore.__tgRedis
  const credentials = resolveRestCredentials()
  if (!credentials) {
    globalStore.__tgRedis = null
    return null
  }
  globalStore.__tgRedis = new Redis({
    url: credentials.url,
    token: credentials.token,
    automaticDeserialization: true,
    retry: false,
  })
  return globalStore.__tgRedis
}

/** Drop-in replacement for tests or scripts that need a fresh client. */
export const resetRedisForTests = (): void => {
  globalStore.__tgRedis = null
  globalStore.__tgRatelimit = null
}

const getLimiter = (): Ratelimit | null => {
  if (globalStore.__tgRatelimit !== undefined) return globalStore.__tgRatelimit
  const redis = getRedis()
  if (!redis) {
    globalStore.__tgRatelimit = null
    return null
  }
  globalStore.__tgRatelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(SEARCH_RATE_LIMIT, '60 s'),
    prefix: KEYS.rateLimit,
    analytics: true,
    timeout: 2500,
  })
  return globalStore.__tgRatelimit
}

export interface RateLimitResult {
  success: boolean
  remaining: number
  reset: number
}

export const rateLimitSearch = async (userId: number): Promise<RateLimitResult> => {
  const limiter = getLimiter()
  if (!limiter) return { success: true, remaining: SEARCH_RATE_LIMIT, reset: 0 }
  try {
    const result = await limiter.limit(String(userId))
    return { success: result.success, remaining: result.remaining, reset: result.reset }
  } catch (error) {
    console.error('[telegram] rate limit unavailable, allowing search', error)
    return { success: true, remaining: SEARCH_RATE_LIMIT, reset: 0 }
  }
}

export const cacheGetJson = async <T>(key: string): Promise<T | null> => {
  const redis = getRedis()
  if (!redis) return null
  try {
    const value = await redis.get<T>(key)
    if (value === null || value === undefined) return null
    if (typeof value === 'string') {
      try {
        return JSON.parse(value) as T
      } catch {
        return null
      }
    }
    return value as T
  } catch (error) {
    console.error('[telegram] redis get failed', key, error)
    return null
  }
}

export const cacheSetJson = async (
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.set(key, JSON.stringify(value), { ex: ttlSeconds })
  } catch (error) {
    console.error('[telegram] redis set failed', key, error)
  }
}

export const readSearchCache = (normalizedQuery: string) =>
  cacheGetJson<SearchDecision>(KEYS.searchCache(normalizedQuery))

export const writeSearchCache = (normalizedQuery: string, decision: SearchDecision) =>
  cacheSetJson(KEYS.searchCache(normalizedQuery), decision, SEARCH_CACHE_TTL_SECONDS)

export const readInlineCache = <T>(normalizedQuery: string) =>
  cacheGetJson<T[]>(KEYS.inlineCache(normalizedQuery))

export const writeInlineCache = (normalizedQuery: string, results: unknown[]) =>
  cacheSetJson(KEYS.inlineCache(normalizedQuery), results, INLINE_CACHE_TTL_SECONDS)

export const istDayKey = (now: Date = new Date()): string => {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

export const bumpStat = async (metric: StatMetric, amount = 1): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  try {
    const day = istDayKey()
    await redis
      .pipeline()
      .incrby(KEYS.stats(metric, day), amount)
      .incrby(KEYS.statsTotal(metric), amount)
      .exec()
  } catch (error) {
    console.error('[telegram] stat bump failed', metric, error)
  }
}

const readNumber = async (key: string): Promise<number> => {
  const redis = getRedis()
  if (!redis) return 0
  try {
    const value = await redis.get<number | string>(key)
    const parsed = Number(value ?? 0)
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

export const readStats = async (now: Date = new Date()): Promise<TelegramStats> => {
  const day = istDayKey(now)
  const [searchesToday, cardsSent, cardsSentToday, watchClicks, watchClicksToday, downloadClicks, downloadClicksToday] =
    await Promise.all([
      readNumber(KEYS.stats('searches', day)),
      readNumber(KEYS.statsTotal('cards')),
      readNumber(KEYS.stats('cards', day)),
      readNumber(KEYS.statsTotal('watch')),
      readNumber(KEYS.stats('watch', day)),
      readNumber(KEYS.statsTotal('download')),
      readNumber(KEYS.stats('download', day)),
    ])
  return {
    day,
    searchesToday,
    cardsSent,
    cardsSentToday,
    watchClicks,
    watchClicksToday,
    downloadClicks,
    downloadClicksToday,
  }
}

export const recordClick = async (kind: 'watch' | 'download'): Promise<void> => {
  await bumpStat(kind)
}

interface MissingLogMember {
  query: string
  user_id: number
  timestamp: number
}

export const logMissingQuery = async ({
  query,
  userId,
  timestamp = Date.now(),
}: {
  query: string
  userId: number | null
  timestamp?: number
}): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  const member: MissingLogMember = {
    query,
    user_id: userId ?? 0,
    timestamp,
  }
  try {
    await redis
      .pipeline()
      .zadd(KEYS.missing, { score: timestamp, member: JSON.stringify(member) })
      .zremrangebyscore(KEYS.missing, 0, timestamp - MISSING_WINDOW_MS)
      .zincrby(KEYS.missingCounts(istDayKey(new Date(timestamp))), 1, query)
      .expire(KEYS.missingCounts(istDayKey(new Date(timestamp))), 35 * 24 * 60 * 60)
      .exec()
  } catch (error) {
    console.error('[telegram] missing query log failed', error)
  }
}

const parseMissingMember = (raw: unknown): MissingLogMember | null => {
  if (!raw) return null
  if (typeof raw === 'object') {
    const value = raw as Partial<MissingLogMember>
    if (typeof value.query === 'string') {
      return { query: value.query, user_id: Number(value.user_id) || 0, timestamp: Number(value.timestamp) || 0 }
    }
    return null
  }
  try {
    const parsed = JSON.parse(String(raw)) as Partial<MissingLogMember>
    if (typeof parsed.query !== 'string') return null
    return {
      query: parsed.query,
      user_id: Number(parsed.user_id) || 0,
      timestamp: Number(parsed.timestamp) || 0,
    }
  } catch {
    return null
  }
}

export const readMissingQueries = async (limit = 20): Promise<MissingQueryEntry[]> => {
  const redis = getRedis()
  if (!redis) return []
  try {
    const cutoff = Date.now() - MISSING_WINDOW_MS
    const rawMembers = await redis.zrange<string[]>(KEYS.missing, cutoff, '+inf', { byScore: true })
    const counts = new Map<string, MissingQueryEntry>()
    for (const raw of rawMembers || []) {
      const parsed = parseMissingMember(raw)
      if (!parsed) continue
      const existing = counts.get(parsed.query)
      if (existing) {
        existing.count += 1
        existing.lastSeen = Math.max(existing.lastSeen, parsed.timestamp)
      } else {
        counts.set(parsed.query, { query: parsed.query, count: 1, lastSeen: parsed.timestamp })
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen)
      .slice(0, limit)
  } catch (error) {
    console.error('[telegram] missing query read failed', error)
    return []
  }
}

export const recentChannelSlugs = async (sinceMs: number): Promise<Set<string>> => {
  const redis = getRedis()
  if (!redis) return new Set()
  try {
    const slugs = await redis.zrange<string[]>(KEYS.channelRecent, Date.now() - sinceMs, '+inf', { byScore: true })
    return new Set(slugs || [])
  } catch {
    return new Set()
  }
}

export const markChannelPosted = async (slug: string): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  const now = Date.now()
  try {
    await redis
      .pipeline()
      .zadd(KEYS.channelRecent, { score: now, member: slug })
      .zremrangebyscore(KEYS.channelRecent, 0, now - 45 * 24 * 60 * 60 * 1000)
      .exec()
  } catch (error) {
    console.error('[telegram] channel post marker failed', error)
  }
}

export const acquireChannelDayLock = async (now: Date = new Date()): Promise<boolean> => {
  const redis = getRedis()
  if (!redis) return true
  try {
    const result = await redis.set(KEYS.channelLock(istDayKey(now)), '1', { nx: true, ex: 26 * 60 * 60 })
    return result === 'OK'
  } catch {
    return true
  }
}

export const releaseChannelDayLock = async (now: Date = new Date()): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.del(KEYS.channelLock(istDayKey(now)))
  } catch {
    // Best-effort cleanup; a failed release just skips today's retry.
  }
}

export const releaseDayCount = async (day: string): Promise<number> => {
  const redis = getRedis()
  if (!redis) return 0
  try {
    const value = await redis.get<number | string>(KEYS.releaseDay(day))
    return Number(value) || 0
  } catch {
    return 0
  }
}

export const bumpReleaseDayCount = async (day: string): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.incr(KEYS.releaseDay(day))
    await redis.expire(KEYS.releaseDay(day), 26 * 60 * 60)
  } catch (error) {
    console.error('[telegram] release day counter failed', error)
  }
}

export const claimReleaseCandidate = async (slug: string): Promise<boolean> => {
  const redis = getRedis()
  if (!redis) return true
  try {
    const result = await redis.set(KEYS.releaseClaim(slug), '1', { nx: true, ex: 20 * 60 * 60 })
    return result === 'OK'
  } catch {
    return true
  }
}

export const releaseReleaseClaim = async (slug: string): Promise<void> => {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.del(KEYS.releaseClaim(slug))
  } catch {
    // Best-effort cleanup.
  }
}

export const redisPing = async (): Promise<{ configured: boolean; ok: boolean }> => {
  const redis = getRedis()
  if (!redis) return { configured: false, ok: false }
  try {
    const result = await redis.ping()
    return { configured: true, ok: result === 'PONG' }
  } catch {
    return { configured: true, ok: false }
  }
}
