// Hindi Exclusive resolver: HDPlay4u (primary) → HDStream4U (movies only).
// Replaces the dead slast430did host (expired TLS certificate). Both sources
// are third-party iframe players; HDStream4U pages are X-Frame-Options: DENY,
// so we hand out their /embed/<id> URL which 302s to the embeddable player.
// Cross-origin iframe playback cannot be observed, so "media not found" is
// detected with a server-side preflight on the player page itself.

import { fetchHubPostHtml, searchHubPosts } from '@/lib/hdhub4u'
import { getMovieDetails, getTVDetails } from '@/lib/tmdb'

export type HindiExclusiveSourceId = 'hdplay4u' | 'hdstream4u'
export type HindiExclusivePreference = 'auto' | HindiExclusiveSourceId

export interface HindiExclusiveSource {
  id: HindiExclusiveSourceId
  label: string
  url: string
}

export interface HindiExclusiveResult {
  url: string
  mode: 'iframe'
  provider: HindiExclusiveSourceId
  sources: HindiExclusiveSource[]
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0 Safari/537.36'
const PROBE_TIMEOUT_MS = 4_000
const CACHE_MS = 5 * 60 * 1000
const CACHE_LIMIT = 200

const cache = new Map<string, { expires: number; value: HindiExclusiveResult | null }>()

const pad2 = (value: number): string => String(value).padStart(2, '0')
const isImdb = (value: string): boolean => /^tt\d{7,10}$/.test(value)

interface DetailsLike {
  title?: string
  name?: string
  release_date?: string
  first_air_date?: string
  external_ids?: { imdb_id?: string | null }
}

const loadDetails = async (
  tmdbId: string,
  mediaType: 'movie' | 'tv'
): Promise<DetailsLike | null> => {
  try {
    const details = await (mediaType === 'movie'
      ? getMovieDetails(tmdbId)
      : getTVDetails(tmdbId))
    if (!details || (details as { success?: boolean }).success === false) return null
    return details as DetailsLike
  } catch {
    return null
  }
}

const play4uUrl = (
  imdbId: string,
  mediaType: 'movie' | 'tv',
  season: number,
  episode: number
): string =>
  mediaType === 'tv'
    ? `https://hdplay4u.tv/series/${imdbId}/s-${pad2(season)}/ep-${pad2(episode)}`
    : `https://hdplay4u.tv/watch/${imdbId}`

const probe = async (url: string, referer: string): Promise<boolean> => {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': USER_AGENT, accept: 'text/html', referer },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      cache: 'no-store',
    })
    if (!response.ok) return false
    const body = (await response.text()).slice(0, 6_000)
    return !/<title>\s*not found/i.test(body)
  } catch {
    return false
  }
}

const probePlay4u = async (
  imdbId: string,
  mediaType: 'movie' | 'tv',
  season: number,
  episode: number
): Promise<HindiExclusiveSource | null> => {
  const url = play4uUrl(imdbId, mediaType, season, episode)
  // A missing episode on a known title silently falls back to a default
  // episode on their side; only whole-title misses return 404.
  return (await probe(url, 'https://hdplay4u.tv/'))
    ? { id: 'hdplay4u', label: 'HDPlay4u', url }
    : null
}

const findHdstream4u = async (
  imdbId: string,
  title: string,
  year: string
): Promise<HindiExclusiveSource | null> => {
  if (!title) return null
  const posts = await searchHubPosts(title, imdbId, year, false)
  for (const post of posts) {
    const html = await fetchHubPostHtml(post.permalink)
    if (!html) continue
    const match = html.match(/https?:\/\/hdstream4u\.com\/file\/([A-Za-z0-9]+)/)
    if (!match) continue
    const url = `https://hdstream4u.com/embed/${match[1]}`
    if (await probe(url, 'https://hdstream4u.com/')) {
      return { id: 'hdstream4u', label: 'HDStream4U', url }
    }
  }
  return null
}

const resolveUncached = async (options: {
  tmdbId: string
  mediaType: 'movie' | 'tv'
  season: number
  episode: number
  imdbId?: string | null
  prefer: HindiExclusivePreference
}): Promise<HindiExclusiveResult | null> => {
  let imdbId =
    options.imdbId && isImdb(options.imdbId) ? options.imdbId : null
  let details: DetailsLike | null = null

  if (!imdbId) {
    details = await loadDetails(options.tmdbId, options.mediaType)
    const fromDetails = details?.external_ids?.imdb_id
    if (fromDetails && isImdb(fromDetails)) imdbId = fromDetails
  }
  if (!imdbId) return null

  if (!details) details = await loadDetails(options.tmdbId, options.mediaType)
  const title = (details?.title ?? details?.name ?? '').trim()
  const year = String(details?.release_date ?? details?.first_air_date ?? '').slice(0, 4)

  const wantPlay = options.prefer === 'auto' || options.prefer === 'hdplay4u'
  const wantStream =
    options.mediaType === 'movie' &&
    (options.prefer === 'auto' || options.prefer === 'hdstream4u')

  // Probe candidates in parallel so the dropdown can offer every live host.
  const [play, stream] = await Promise.all([
    wantPlay
      ? probePlay4u(imdbId, options.mediaType, options.season, options.episode)
      : Promise.resolve(null),
    wantStream ? findHdstream4u(imdbId, title, year) : Promise.resolve(null),
  ])

  // HDStream4U's embed is a bare player page (turboembed); HDPlay4u serves its
  // full site inside the iframe. Prefer the clean player for movies when both
  // are live, but keep HDPlay4u as the always-available host.
  const sources: HindiExclusiveSource[] = []
  if (stream) sources.push(stream)
  if (play) sources.push(play)
  if (sources.length === 0) return null

  const preferredId =
    options.prefer === 'hdstream4u' || options.prefer === 'hdplay4u'
      ? options.prefer
      : null
  const chosen = (preferredId && sources.find((source) => source.id === preferredId)) || sources[0]

  return { url: chosen.url, mode: 'iframe', provider: chosen.id, sources }
}

export const resolveHindiExclusive = async (options: {
  tmdbId: string
  mediaType: 'movie' | 'tv'
  season: number
  episode: number
  imdbId?: string | null
  prefer: HindiExclusivePreference
}): Promise<HindiExclusiveResult | null> => {
  const key = `${options.tmdbId}:${options.mediaType}:${options.season}:${options.episode}:${options.prefer}`
  const cached = cache.get(key)
  if (cached && cached.expires > Date.now()) return cached.value

  const value = await resolveUncached(options)
  if (cache.size > CACHE_LIMIT) cache.clear()
  cache.set(key, { expires: Date.now() + CACHE_MS, value })
  return value
}
