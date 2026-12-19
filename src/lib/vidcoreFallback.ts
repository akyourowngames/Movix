export type VidcoreFallbackSourceId = 'vidcore' | 'vidsrc'
export type VidcoreFallbackPreference = 'auto' | VidcoreFallbackSourceId

export interface VidcoreFallbackSource {
  id: VidcoreFallbackSourceId
  label: string
  url: string
}

export interface VidcoreFallbackResult {
  url: string
  mode: 'iframe'
  provider: VidcoreFallbackSourceId
  sources: VidcoreFallbackSource[]
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0 Safari/537.36'
const PROBE_TIMEOUT_MS = 3_000
const CACHE_MS = 5 * 60 * 1000
const CACHE_LIMIT = 200
const cache = new Map<string, { expires: number; value: VidcoreFallbackResult | null }>()
const isImdb = (value: string): boolean => /^tt\d{7,10}$/.test(value)

const vidcoreUrl = (tmdbId: string, mediaType: 'movie' | 'tv', season: number, episode: number): string =>
  mediaType === 'tv'
    ? `https://vidcore.org/embed/tv/${tmdbId}/${season}/${episode}`
    : `https://vidcore.org/embed/movie/${tmdbId}`

const vidsrcUrl = (imdbId: string, mediaType: 'movie' | 'tv', season: number, episode: number): string =>
  mediaType === 'tv'
    ? `https://vidsrc.sh/embed/tv/${imdbId}/${season}/${episode}`
    : `https://vidsrc.sh/embed/movie/${imdbId}`

const UNHEALTHY_VIDCORE_PATTERN = /1xbet-official\.wiki|d7oc8z3lu6svo\.cloudfront\.net/i

const probeVidcore = async (url: string): Promise<boolean> => {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': USER_AGENT, accept: 'text/html', referer: 'https://vidcore.org/' },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      cache: 'no-store',
    })
    if (!response.ok) return false
    const body = (await response.text()).slice(0, 8_000)
    if (UNHEALTHY_VIDCORE_PATTERN.test(body)) return false
    return /framextv/i.test(body)
  } catch {
    return false
  }
}

const resolveUncached = async (options: {
  tmdbId: string
  mediaType: 'movie' | 'tv'
  season: number
  episode: number
  imdbId?: string | null
  prefer: VidcoreFallbackPreference
}): Promise<VidcoreFallbackResult | null> => {
  const vcUrl = vidcoreUrl(options.tmdbId, options.mediaType, options.season, options.episode)
  const imdb = options.imdbId && isImdb(options.imdbId) ? options.imdbId : null
  const vidcoreLive = await probeVidcore(vcUrl)

  const sources: VidcoreFallbackSource[] = []
  if (imdb) {
    sources.push({
      id: 'vidsrc',
      label: 'VidSrc',
      url: vidsrcUrl(imdb, options.mediaType, options.season, options.episode),
    })
  }
  if (vidcoreLive) sources.push({ id: 'vidcore', label: 'VidCore', url: vcUrl })
  if (sources.length === 0) return null

  const requested =
    options.prefer !== 'auto' ? sources.find((source) => source.id === options.prefer) : undefined
  const chosen = requested || sources[0]
  return { url: chosen.url, mode: 'iframe', provider: chosen.id, sources }
}

export const resolveVidcoreFallback = async (options: {
  tmdbId: string
  mediaType: 'movie' | 'tv'
  season: number
  episode: number
  imdbId?: string | null
  prefer: VidcoreFallbackPreference
}): Promise<VidcoreFallbackResult | null> => {
  const key = `${options.tmdbId}:${options.mediaType}:${options.season}:${options.episode}:${options.imdbId || ''}:${options.prefer}`
  const cached = cache.get(key)
  if (cached && cached.expires > Date.now()) return cached.value

  const value = await resolveUncached(options)
  if (cache.size > CACHE_LIMIT) cache.clear()
  cache.set(key, { expires: Date.now() + CACHE_MS, value })
  return value
}
