import { NextRequest, NextResponse } from 'next/server'
import { searchCatalog, type TMDBMovie, type TitleLanguage } from '@/lib/tmdb'
import { toCatalogItem } from '@/lib/catalog'
import { rateLimit } from '@/lib/rateLimit'
import { candidateFromSearch, enrichCandidate } from '@/lib/telegram/titleCard'

const MAX_LIMIT = 20
const isInternalBotRequest = (request: NextRequest): boolean => {
  const secret = (process.env.TG_WEBHOOK_SECRET || '').trim()
  const header = (request.headers.get('x-movix-internal') || '').trim()
  return Boolean(secret && header && secret === header)
}

export async function GET(request: NextRequest) {
  if (!isInternalBotRequest(request)) {
    const limited = rateLimit(request, 'search', 60, 60_000)
    if (limited) return limited
  }

  const params = request.nextUrl.searchParams
  const query = (params.get('q') || '').trim()
  const type = params.get('type') === 'tv' ? 'tv' : params.get('type') === 'movie' ? 'movie' : 'both'
  const lang: TitleLanguage = params.get('lang') === 'hi' ? 'hi' : 'en'
  const rawLimit = params.get('limit')
  const parsedLimit = rawLimit !== null && /^\d+$/.test(rawLimit) ? Number(rawLimit) : null
  const limit = parsedLimit === null ? null : Math.min(Math.max(parsedLimit, 1), MAX_LIMIT)

  if (query.length < 2) {
    return NextResponse.json({ results: [] })
  }

  // Bound user-controlled upstream queries to reduce abuse and provider cost.
  if (query.length > 100) {
    return NextResponse.json({ results: [], error: 'query_too_long' }, {
      status: 400,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  const requested: Array<'movie' | 'tv'> = type === 'tv' ? ['tv'] : type === 'movie' ? ['movie'] : ['movie', 'tv']
  const responses = await Promise.all(
    requested.map((media) => searchCatalog(media, query, lang))
  )

  const successful = responses.filter((response) => response.ok)
  if (successful.length === 0) {
    return NextResponse.json(
      { results: [], error: 'search_unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const seen = new Set<string>()
  const candidates = responses
    .flatMap((response, index) =>
      response.ok
        ? response.results.map((item: TMDBMovie) => candidateFromSearch(item, requested[index]))
        : []
    )
    .filter((candidate) => {
      const key = `${candidate.media_type}:${candidate.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((candidate) => ({
      ...toCatalogItem(
        {
          id: candidate.id,
          title: candidate.title,
          poster_path: candidate.poster_path,
          release_date: candidate.release_date,
          vote_average: candidate.vote_average,
          genre_ids: candidate.genre_ids,
          original_language: candidate.original_language || undefined,
        },
        candidate.media_type
      ),
      ...candidate,
    }))

  // The bot's `?limit=8` (or inline `?limit=20`) asks for card-ready fields.
  // Regular site searches keep the lighter payload and original ordering.
  const results = limit === null
    ? candidates
    : await Promise.all(candidates.slice(0, limit).map((candidate) => enrichCandidate(candidate as never)))

  return NextResponse.json(
    { results },
    {
      headers: {
        'Cache-Control':
          'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
      },
    }
  )
}
