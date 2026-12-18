import type { Api } from 'grammy'
import { getTelegramConfig } from './config.ts'
import { deliverReleaseCard, type DeliveryResult } from './deliver.ts'
import {
  bumpReleaseDayCount,
  claimReleaseCandidate,
  markChannelPosted,
  recentChannelSlugs,
  releaseDayCount,
  releaseReleaseClaim,
} from './redis.ts'
import { releaseCaptionFor, releaseKeyboard, releaseSpecsFromDownloads } from './format.ts'
import { parseTitleSlug, type MediaType } from './slug.ts'
import { fetchDownloads, resolveTitleById, SiteUnavailableError } from './siteApi.ts'
import type { DownloadPayload, TelegramTitle } from './types.ts'

export const MAX_RELEASES_PER_DAY = 2
export const MAX_RELEASE_CANDIDATES = 5
export const RELEASE_DEDUPE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const DEFAULT_DEADLINE_MS = 40_000
const INDIAN_LANGUAGES = new Set(['hi', 'ta', 'te', 'ml', 'kn', 'pa', 'bn', 'mr', 'gu', 'ur'])

export interface ReleaseCandidate {
  id: number
  media_type: MediaType
  title: string
  popularity: number
  original_language: string
}

export interface ReleasePreview {
  slug: string
  title: string
  media_type: MediaType
  caption: string
  specs: string[]
  keyboard: ReturnType<typeof releaseKeyboard>
}

export interface ReleaseSkip {
  id: number
  media_type: MediaType
  reason: string
}

export interface ReleasePosted {
  slug: string
  mode?: string
}

export interface ReleaseDeps {
  discoverMovies: (date: string) => Promise<ReleaseCandidate[]>
  discoverTV: (date: string) => Promise<ReleaseCandidate[]>
  resolveCard: (mediaType: MediaType, id: number) => Promise<TelegramTitle | null>
  fetchDownloads: (mediaType: MediaType, id: number) => Promise<DownloadPayload>
  recentSlugs: (sinceMs: number) => Promise<Set<string>>
  claim: (slug: string) => Promise<boolean>
  releaseClaim: (slug: string) => Promise<void>
  dayCount: (day: string) => Promise<number>
  bumpDayCount: (day: string) => Promise<void>
  markPosted: (slug: string) => Promise<void>
  deliver: (
    api: Api | null,
    channelId: string,
    site: string,
    card: TelegramTitle,
    payload: DownloadPayload
  ) => Promise<DeliveryResult>
}

export type ReleasePushResult =
  | {
      ok: true
      status: 'done' | 'skipped'
      reason?: 'daily_cap' | 'no_candidates'
      date: string
      dryRun: boolean
      posted: ReleasePosted[]
      skipped: ReleaseSkip[]
      previews: ReleasePreview[]
    }
  | { ok: false; reason: 'site_unavailable' | 'channel_unavailable' }

export interface ReleasePushOptions {
  now?: Date
  date?: string
  dryRun?: boolean
  deps?: Partial<ReleaseDeps>
  deadlineMs?: number
}

export const istDate = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)

export const isIndiaRelevant = (candidate: ReleaseCandidate): boolean => {
  const language = (candidate.original_language || '').toLowerCase()
  if (INDIAN_LANGUAGES.has(language)) return true
  if (candidate.popularity >= 20) return true
  return language === 'en' && candidate.popularity >= 40
}

export const rankReleaseCandidates = (
  movies: ReleaseCandidate[],
  shows: ReleaseCandidate[]
): ReleaseCandidate[] => {
  const seen = new Set<string>()
  return [...movies, ...shows]
    .filter(isIndiaRelevant)
    .filter((candidate) => {
      const key = `${candidate.media_type}:${candidate.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => b.popularity - a.popularity || a.id - b.id)
    .slice(0, MAX_RELEASE_CANDIDATES)
}

export const isCardAlreadyPosted = (
  card: Pick<TelegramTitle, 'id' | 'media_type' | 'slug'>,
  recentSlugs: Set<string>
): boolean => {
  if (recentSlugs.has(card.slug)) return true
  return Array.from(recentSlugs).some((posted) => {
    const parsed = parseTitleSlug(posted)
    return parsed?.id === card.id && parsed.mediaType === card.media_type
  })
}

const fetchDiscoverMovies = async (date: string): Promise<ReleaseCandidate[]> => {
  const { getDiscoverMovies } = await import('@/lib/tmdb')
  const response = await getDiscoverMovies({
    'primary_release_date.gte': date,
    'primary_release_date.lte': date,
    sort_by: 'popularity.desc',
    page: 1,
  })
  if (!response.ok) return []
  return response.results.map((raw) => ({
    id: raw.id,
    media_type: 'movie' as const,
    title: raw.title || raw.original_title || 'Untitled',
    popularity: Number(raw.popularity) || 0,
    original_language: raw.original_language || '',
  }))
}

const fetchDiscoverTV = async (date: string): Promise<ReleaseCandidate[]> => {
  const { getDiscoverTV } = await import('@/lib/tmdb')
  const response = await getDiscoverTV({
    'first_air_date.gte': date,
    'first_air_date.lte': date,
    sort_by: 'popularity.desc',
    page: 1,
  })
  if (!response.ok) return []
  return response.results.map((raw) => ({
    id: raw.id,
    media_type: 'tv' as const,
    title: raw.name || raw.title || raw.original_name || 'Untitled',
    popularity: Number(raw.popularity) || 0,
    original_language: raw.original_language || '',
  }))
}

const defaultDeps: ReleaseDeps = {
  discoverMovies: fetchDiscoverMovies,
  discoverTV: fetchDiscoverTV,
  resolveCard: async (mediaType, id) => resolveTitleById(mediaType, id),
  fetchDownloads,
  recentSlugs: recentChannelSlugs,
  claim: claimReleaseCandidate,
  releaseClaim: releaseReleaseClaim,
  dayCount: releaseDayCount,
  bumpDayCount: bumpReleaseDayCount,
  markPosted: markChannelPosted,
  deliver: async (api, channelId, site, card, payload) => {
    if (!api) throw new Error('Telegram API unavailable')
    return deliverReleaseCard(api, channelId, site, card, payload)
  },
}

const hasMirrors = (payload: DownloadPayload): boolean =>
  payload.providers.some((provider) => provider.mirrors.some((mirror) => Boolean(mirror.url)))

export const pushReleaseDayToChannel = async (
  api: Api | null,
  options: ReleasePushOptions = {}
): Promise<ReleasePushResult> => {
  const deps: ReleaseDeps = { ...defaultDeps, ...options.deps }
  const config = getTelegramConfig()
  const now = options.now ?? new Date()
  const date = options.date ?? istDate(now)
  const dryRun = Boolean(options.dryRun)
  const deadlineMs = options.deadlineMs ?? DEFAULT_DEADLINE_MS
  const startedAt = Date.now()
  const posted: ReleasePosted[] = []
  const skipped: ReleaseSkip[] = []
  const previews: ReleasePreview[] = []

  try {
    const [movies, shows] = await Promise.all([
      deps.discoverMovies(date),
      deps.discoverTV(date),
    ])
    const candidates = rankReleaseCandidates(movies, shows)
    if (candidates.length === 0) {
      return { ok: true, status: 'skipped', reason: 'no_candidates', date, dryRun, posted, skipped, previews }
    }

    const recent = await deps.recentSlugs(RELEASE_DEDUPE_WINDOW_MS)
    let postedToday = await deps.dayCount(date)

    if (!dryRun && postedToday >= MAX_RELEASES_PER_DAY) {
      return { ok: true, status: 'skipped', reason: 'daily_cap', date, dryRun, posted, skipped, previews }
    }

    for (const candidate of candidates) {
      if (Date.now() - startedAt > deadlineMs) break
      if (!dryRun && postedToday >= MAX_RELEASES_PER_DAY) {
        skipped.push({ id: candidate.id, media_type: candidate.media_type, reason: 'daily_cap' })
        continue
      }

      const card = await deps.resolveCard(candidate.media_type, candidate.id)
      if (!card) {
        skipped.push({ id: candidate.id, media_type: candidate.media_type, reason: 'unresolved' })
        continue
      }
      if (isCardAlreadyPosted(card, recent)) {
        skipped.push({ id: candidate.id, media_type: candidate.media_type, reason: 'recently_posted' })
        continue
      }

      const payload = await deps.fetchDownloads(card.media_type, card.id)
      if (!hasMirrors(payload)) {
        skipped.push({ id: candidate.id, media_type: candidate.media_type, reason: 'no_mirrors' })
        continue
      }

      const specs = releaseSpecsFromDownloads(payload)
      const caption = releaseCaptionFor(card, specs)
      const keyboard = releaseKeyboard(config.site, card)

      if (dryRun) {
        previews.push({
          slug: card.slug,
          title: card.title,
          media_type: card.media_type,
          caption,
          specs,
          keyboard,
        })
        continue
      }

      const claimed = await deps.claim(card.slug)
      if (!claimed) {
        skipped.push({ id: candidate.id, media_type: candidate.media_type, reason: 'claim_busy' })
        continue
      }

      try {
        const delivered = await deps.deliver(api, config.channelId, config.site, card, payload)
        await deps.markPosted(card.slug)
        await deps.bumpDayCount(date)
        recent.add(card.slug)
        postedToday += 1
        posted.push({ slug: card.slug, mode: delivered.mode })
      } catch (error) {
        await deps.releaseClaim(card.slug)
        console.error('[telegram] release post failed', card.slug, error)
        return { ok: false, reason: 'channel_unavailable' }
      }
    }

    return { ok: true, status: 'done', date, dryRun, posted, skipped, previews }
  } catch (error) {
    if (error instanceof SiteUnavailableError) {
      return { ok: false, reason: 'site_unavailable' }
    }
    console.error('[telegram] release push failed', error)
    return { ok: false, reason: 'channel_unavailable' }
  }
}
