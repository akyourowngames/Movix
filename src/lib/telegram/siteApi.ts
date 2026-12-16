import { getSiteBase } from './config.ts'
import { normalizeSearchQuery, rankCandidates, SEARCH_LIMIT, type RankedCandidate, type SearchCandidate } from './match.ts'
import { parseTitleSlug, type MediaType } from './slug.ts'
import type { DownloadPayload, SiteSearchResponse, TelegramTitle, TrendingItem, TrendingResponse } from './types.ts'

export class SiteUnavailableError extends Error {
  constructor(message = 'Site API unavailable') {
    super(message)
    this.name = 'SiteUnavailableError'
  }
}

export const INLINE_FETCH_LIMIT = 20
const REQUEST_TIMEOUT_MS = 9_000

interface SiteFetchOptions {
  allowNotFound?: boolean
  timeoutMs?: number
}

const siteHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = { accept: 'application/json' }
  const secret = (process.env.TG_WEBHOOK_SECRET || '').trim()
  if (secret) headers['x-movix-internal'] = secret
  return headers
}

const fetchSite = async (path: string, options: SiteFetchOptions = {}): Promise<Response | null> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${getSiteBase()}${path}`, {
      headers: siteHeaders(),
      signal: controller.signal,
      cache: 'no-store',
    })
    if (options.allowNotFound && response.status === 404) return null
    if (!response.ok) {
      throw new SiteUnavailableError(`Site API responded ${response.status} for ${path}`)
    }
    return response
  } catch (error) {
    if (error instanceof SiteUnavailableError) throw error
    throw new SiteUnavailableError((error as Error)?.message || 'Site API request failed')
  } finally {
    clearTimeout(timer)
  }
}

const readJson = async <T>(response: Response, path: string): Promise<T> => {
  try {
    return (await response.json()) as T
  } catch {
    throw new SiteUnavailableError(`Site API returned invalid JSON for ${path}`)
  }
}

export interface SearchSiteResult {
  ranked: RankedCandidate[]
  candidates: SearchCandidate[]
}

export const searchSite = async (query: string, limit = SEARCH_LIMIT): Promise<SearchSiteResult> => {
  const path = `/api/search?q=${encodeURIComponent(query)}&limit=${limit}`
  const response = await fetchSite(path)
  const body = await readJson<SiteSearchResponse>(response!, path)
  if (!Array.isArray(body?.results)) {
    throw new SiteUnavailableError('Site search payload is missing results')
  }
  return {
    candidates: body.results,
    ranked: rankCandidates(query, body.results),
  }
}

export const resolveTitle = async (slug: string): Promise<TelegramTitle | null> => {
  const path = `/api/telegram/title?slug=${encodeURIComponent(slug)}`
  const response = await fetchSite(path, { allowNotFound: true })
  if (!response) return null
  const body = await readJson<{ card?: TelegramTitle }>(response, path)
  if (!body?.card || !body.card.slug) {
    throw new SiteUnavailableError('Title payload is missing card data')
  }
  return body.card
}

export const resolveTitleById = async (
  mediaType: MediaType,
  id: number
): Promise<TelegramTitle | null> => {
  const path = `/api/telegram/title?media=${encodeURIComponent(mediaType)}&id=${id}`
  const response = await fetchSite(path, { allowNotFound: true })
  if (!response) return null
  const body = await readJson<{ card?: TelegramTitle }>(response, path)
  if (!body?.card || !body.card.slug) {
    throw new SiteUnavailableError('Title payload is missing card data')
  }
  return body.card
}

export const fetchDownloads = async (
  mediaType: MediaType,
  id: number
): Promise<DownloadPayload> => {
  const path = `/api/telegram/downloads?media=${encodeURIComponent(mediaType)}&id=${id}`
  const response = await fetchSite(path, { timeoutMs: 25_000 })
  const body = await readJson<DownloadPayload>(response!, path)
  if (!body?.title || !Array.isArray(body.providers)) {
    throw new SiteUnavailableError('Downloads payload is missing providers')
  }
  return body
}

export const fetchTrending = async (): Promise<TrendingItem[]> => {
  const path = '/api/catalog?type=all&category=trending&page=1'
  const response = await fetchSite(path)
  const body = await readJson<TrendingResponse>(response!, path)
  if (!Array.isArray(body?.results)) {
    throw new SiteUnavailableError('Catalog payload is missing results')
  }
  return body.results.filter((item) => item && Number.isFinite(item.id) && (item.media_type === 'movie' || item.media_type === 'tv'))
}

const randomOf = <T>(items: T[], exclude: Set<string> = new Set()): T[] => {
  const available = items.filter((item) => !exclude.has((item as TrendingItem).id + ':' + (item as TrendingItem).media_type))
  const pool = available.length > 0 ? available : items
  return [...pool].sort(() => Math.random() - 0.5)
}

export const pickRandomTrendingCard = async (): Promise<TelegramTitle> => {
  const items = await fetchTrending()
  if (items.length === 0) throw new SiteUnavailableError('Trending row is empty')
  const shuffled = randomOf(items)
  const tried = new Set<string>()
  for (const item of shuffled.slice(0, 5)) {
    const mediaType = item.media_type as MediaType
    tried.add(`${item.id}:${mediaType}`)
    const card = await resolveTitleById(mediaType, item.id)
    if (card) return card
  }
  throw new SiteUnavailableError('Trending titles could not be resolved')
}

export const pickUnpostedTrendingCard = async (
  postedSlugs: Set<string>
): Promise<TelegramTitle | null> => {
  const items = await fetchTrending()
  if (items.length === 0) throw new SiteUnavailableError('Trending row is empty')
  const ordered = randomOf(items)
  for (const item of ordered) {
    const mediaType = item.media_type as MediaType
    const matchesPosted = Array.from(postedSlugs).some((posted) => {
      const parsed = parseTitleSlug(posted)
      return parsed?.id === item.id && parsed.mediaType === mediaType
    })
    if (matchesPosted) continue
    const card = await resolveTitleById(mediaType, item.id)
    if (card && !postedSlugs.has(card.slug)) return card
  }
  // Everything in the current row was already posted recently; return null so
  // the caller can skip instead of spamming the channel with a duplicate.
  return null
}

/** Re-exported for tests / callers that normalize inline queries. */
export { normalizeSearchQuery }

/** Normalize an inline query and return cards ranked for the catalogue. */
export const buildInlineResults = (
  query: string,
  candidates: SearchCandidate[],
  maxTotal = INLINE_FETCH_LIMIT
): TelegramTitle[] =>
  rankCandidates(query, candidates)
    .filter((item) => item.score >= 45 && Boolean(item.poster_url))
    .slice(0, maxTotal) as unknown as TelegramTitle[]
