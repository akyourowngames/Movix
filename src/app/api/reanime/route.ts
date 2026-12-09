import { NextRequest, NextResponse } from 'next/server'
import { getTitleBasics } from '@/lib/tmdb'
import { rateLimit } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

const REANIME = 'https://reanime.cz'
const MAPPINGS = 'https://api.ani.zip/mappings'
const ANILIST = 'https://graphql.anilist.co'
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'

interface ReAnimeServer {
  serverName?: string
  dataLink?: string
  dataType?: string
}

interface AniListMedia {
  id: number
  format?: string | null
  seasonYear?: number | null
  title?: { romaji?: string | null; english?: string | null; native?: string | null }
}

interface TmdbBasics {
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  release_date?: string
  first_air_date?: string
  seasons?: { season_number?: number; name?: string; air_date?: string | null }[]
}

const cache = new Map<string, { expiresAt: number; value: Record<string, unknown> }>()
const CACHE_TTL_MS = 10 * 60 * 1000
const idCache = new Map<string, { expiresAt: number; value: number | null }>()
const ID_CACHE_TTL_MS = 24 * 60 * 60 * 1000

const deaccent = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const normalize = (value: string) =>
  deaccent(value)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const tokens = (value: string) => new Set(normalize(value).split(' ').filter(Boolean))

const overlap = (a: string, b: string) => {
  const left = tokens(a)
  const right = tokens(b)
  if (!left.size || !right.size) return 0
  let shared = 0
  left.forEach((token) => {
    if (right.has(token)) shared += 1
  })
  return shared / Math.max(left.size, right.size)
}

const seasonNumber = (value: string) => {
  const text = normalize(value)
  const match =
    text.match(/\bseason\s*(\d+)\b/) ||
    text.match(/\b(\d+)\s*(?:st|nd|rd|th)\s*season\b/) ||
    text.match(/\b(\d+)\s*(?:st|nd|rd|th)\s*cour\b/)
  return match ? Number(match[1]) : 0
}

const SEASON_STOP_WORDS = new Set(['season', 'the', 'of', 'arc'])
const seasonWords = (name: string) =>
  new Set(normalize(name).split(' ').filter((word) => word && !SEASON_STOP_WORDS.has(word)))

const fetchJson = async <T>(url: string, init?: RequestInit): Promise<T | null> => {
  try {
    const response = await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

const fetchMapping = async (tmdbId: string) => {
  const key = `mapping:${tmdbId}`
  const cached = idCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.value

  const data = await fetchJson<{ mappings?: { anilist_id?: number } }>(
    `${MAPPINGS}?themoviedb_id=${encodeURIComponent(tmdbId)}`,
    { headers: { Accept: 'application/json', 'User-Agent': UA } }
  )
  const anilistId =
    typeof data?.mappings?.anilist_id === 'number' && data.mappings.anilist_id > 0
      ? data.mappings.anilist_id
      : null

  idCache.set(key, { value: anilistId, expiresAt: Date.now() + ID_CACHE_TTL_MS })
  return anilistId
}

const searchAniList = async (title: string): Promise<AniListMedia[]> => {
  const query = `query ($search: String) {
    Page(perPage: 12) {
      media(search: $search, type: ANIME) {
        id
        format
        seasonYear
        title { romaji english native }
      }
    }
  }`

  const data = await fetchJson<{ data?: { Page?: { media?: AniListMedia[] } } }>(ANILIST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ query, variables: { search: title } }),
  })
  return data?.data?.Page?.media ?? []
}

const mediaTitles = (media: AniListMedia) =>
  [media.title?.english, media.title?.romaji, media.title?.native].filter(
    (value): value is string => typeof value === 'string' && Boolean(value.trim())
  )

const pickAniListId = async (
  tmdbId: string,
  mediaType: 'movie' | 'tv',
  basics: TmdbBasics,
  season: number
): Promise<number | null> => {
  const cacheKey = `anilist:${mediaType}:${tmdbId}:${season}`
  const cached = idCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.value

  const title = mediaType === 'tv' ? basics.name || basics.title : basics.title || basics.name
  const original =
    mediaType === 'tv' ? basics.original_name || basics.original_title : basics.original_title || basics.original_name
  const queries = Array.from(new Set([title, original].filter((q): q is string => Boolean(q && q.trim()))))

  const seasonEntry =
    mediaType === 'tv' ? basics.seasons?.find((entry) => entry.season_number === season) : undefined
  const seasonYear =
    mediaType === 'tv' ? seasonEntry?.air_date?.slice(0, 4) : basics.release_date?.slice(0, 4)
  const nameWords = seasonEntry?.name ? seasonWords(seasonEntry.name) : new Set<string>()
  const firstAirYear = basics.first_air_date?.slice(0, 4)

  const mapping = await fetchMapping(tmdbId)

  if (mediaType === 'movie' && mapping) {
    idCache.set(cacheKey, { value: mapping, expiresAt: Date.now() + ID_CACHE_TTL_MS })
    return mapping
  }
  if (mediaType === 'tv' && season <= 1 && mapping) {
    idCache.set(cacheKey, { value: mapping, expiresAt: Date.now() + ID_CACHE_TTL_MS })
    return mapping
  }

  const media: AniListMedia[] = []
  for (const query of queries) {
    try {
      media.push(...(await searchAniList(query)))
    } catch {
      // Try the next title variant.
    }
  }

  const formats = mediaType === 'movie' ? new Set(['MOVIE']) : new Set(['TV', 'TV_SHORT', 'ONA'])
  const ranked = media
    .filter((entry) => entry.id > 0 && formats.has(String(entry.format || '').toUpperCase()))
    .map((entry) => {
      const match = Math.max(...queries.map((query) => Math.max(...mediaTitles(entry).map((t) => overlap(query, t)), 0)), 0)
      let score = match * 100

      if (mediaType === 'movie') {
        if (seasonYear && entry.seasonYear === Number(seasonYear)) score += 40
      } else {
        const titleText = mediaTitles(entry).join(' ')
        const foundSeason = seasonNumber(titleText)
        if (season > 1) {
          if (foundSeason === season) score += 140
          else if (foundSeason) score -= 120

          const yearDelta =
            seasonYear && entry.seasonYear
              ? Math.abs(entry.seasonYear - Number(seasonYear))
              : Infinity
          if (yearDelta === 0) score += 80
          else if (yearDelta <= 1) score += 50

          // Named seasons ("The Final Season") are not numbered, so match the
          // season's own title words against the AniList entry.
          if (nameWords.size) {
            const titleWords = tokens(titleText)
            let shared = 0
            nameWords.forEach((word) => {
              if (titleWords.has(word)) shared += 1
            })
            if (shared / nameWords.size >= 0.5) score += 100
          }
        } else {
          if (foundSeason === 1 || foundSeason === 0) score += 40
          else score -= 140
          if (firstAirYear && entry.seasonYear === Number(firstAirYear)) score += 60
        }
      }
      return { id: entry.id, score }
    })
    .filter((entry) => entry.score >= 34)
    .sort((a, b) => b.score - a.score)

  const resolved = ranked[0]?.id ?? mapping ?? null
  idCache.set(cacheKey, { value: resolved, expiresAt: Date.now() + ID_CACHE_TTL_MS })
  return resolved
}

const fetchFlixServers = async (anilistId: number, episode: number) => {
  const data = await fetchJson<{ success?: boolean; servers?: ReAnimeServer[] }>(
    `${REANIME}/api/flix/${anilistId}/${episode}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': UA,
        Referer: `${REANIME}/`,
      },
    }
  )
  if (!data?.success || !Array.isArray(data.servers)) return []
  return data.servers.filter(
    (server) => typeof server.dataLink === 'string' && /^https:\/\//i.test(server.dataLink)
  )
}

const pickServer = (servers: ReAnimeServer[], lang: 'sub' | 'dub') =>
  servers.find((server) => server.dataType === lang && server.serverName === 'HD-1') ||
  servers.find((server) => server.dataType === lang) ||
  servers.find((server) => server.dataType === 'sub' && server.serverName === 'HD-1') ||
  servers.find((server) => server.dataType === 'sub') ||
  servers[0]

const withDubAudio = (url: string, lang: 'sub' | 'dub') => {
  if (lang !== 'dub') return url
  try {
    const target = new URL(url)
    target.searchParams.set('a', '1')
    return target.toString()
  } catch {
    return url
  }
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'reanime', 30, 60_000)
  if (limited) return limited

  const params = request.nextUrl.searchParams
  const mediaType = params.get('type') === 'movie' ? 'movie' : 'tv'
  const tmdbId = params.get('tmdbId') || ''
  if (!/^\d{1,9}$/.test(tmdbId)) {
    return NextResponse.json({ error: 'invalid_tmdb_id' }, { status: 400 })
  }

  const season = Math.min(Math.max(Number(params.get('season')) || 1, 1), 500)
  const episode = Math.min(Math.max(Number(params.get('episode')) || 1, 1), 10_000)
  const lang: 'sub' | 'dub' = params.get('lang') === 'dub' ? 'dub' : 'sub'
  const cacheKey = `reanime:${mediaType}:${tmdbId}:${season}:${episode}:${lang}`
  const cached = cache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.value, { headers: { 'Cache-Control': 'no-store' } })
  }

  try {
    const basics = (await getTitleBasics(mediaType, tmdbId)) as TmdbBasics | null
    if (!basics) {
      return NextResponse.json({ error: 'title_not_found' }, { status: 404 })
    }

    const anilistId = await pickAniListId(
      tmdbId,
      mediaType,
      basics,
      mediaType === 'movie' ? 1 : season
    )
    if (!anilistId) {
      return NextResponse.json({ error: 'stream_not_found' }, { status: 404 })
    }

    const servers = await fetchFlixServers(anilistId, mediaType === 'movie' ? 1 : episode)
    const server = pickServer(servers, lang)
    if (!server?.dataLink) {
      return NextResponse.json({ error: 'stream_not_found' }, { status: 404 })
    }

    const payload = {
      url: withDubAudio(server.dataLink, lang),
      mode: 'iframe',
      provider: 'Re:ANIME',
      server: server.serverName || 'FlixCloud',
      lang: server.dataType === 'dub' ? 'dub' : 'sub',
      verified: true,
      episode: mediaType === 'movie' ? 1 : episode,
    }
    if (cache.size > 200) cache.clear()
    cache.set(cacheKey, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS })
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'provider_unavailable' }, { status: 502 })
  }
}
