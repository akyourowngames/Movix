import { NextRequest, NextResponse } from 'next/server'
import { getMovieDetails, getTVDetails } from '@/lib/tmdb'
import { getDownloadProviders } from '@/lib/directSources'
import { buildTitleSlug, parseTitleSlug, type MediaType } from '@/lib/telegram/slug'
import { rateLimit } from '@/lib/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_MIRRORS_PER_PROVIDER = 8

const isInternalBotRequest = (request: NextRequest): boolean => {
  const secret = (process.env.TG_WEBHOOK_SECRET || '').trim()
  const header = (request.headers.get('x-movix-internal') || '').trim()
  return Boolean(secret && header && secret === header)
}

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export async function GET(request: NextRequest) {
  if (!isInternalBotRequest(request)) {
    const limited = rateLimit(request, 'telegram-downloads', 30, 60_000)
    if (limited) return limited
  }

  const params = request.nextUrl.searchParams
  let mediaType: MediaType | null = null
  let id: number | null = null

  const rawSlug = params.get('slug')
  if (rawSlug) {
    const parsed = parseTitleSlug(rawSlug)
    if (!parsed) {
      return NextResponse.json({ error: 'invalid_slug' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
    }
    mediaType = parsed.mediaType
    id = parsed.id
  } else {
    const media = params.get('media')
    const rawId = params.get('id') || ''
    if ((media !== 'movie' && media !== 'tv') || !/^\d{1,9}$/.test(rawId)) {
      return NextResponse.json({ error: 'invalid_title' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
    }
    mediaType = media
    id = Number(rawId)
  }

  try {
    const rawDetails =
      mediaType === 'movie'
        ? await getMovieDetails(String(id))
        : await getTVDetails(String(id))

    if (!rawDetails || rawDetails.success === false || rawDetails.status_code === 34) {
      return NextResponse.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    }

    const title = String(
      (mediaType === 'movie' ? rawDetails.title : rawDetails.name) ||
        rawDetails.original_title ||
        rawDetails.original_name ||
        ''
    ).trim()
    if (!title) {
      return NextResponse.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    }

    const rawDate = String(rawDetails.release_date || rawDetails.first_air_date || '')
    const yearMatch = rawDate.match(/^(\d{4})/)
    const year = yearMatch ? Number(yearMatch[1]) : null
    const imdbId = rawDetails.external_ids?.imdb_id || null

    const panels = await getDownloadProviders(title, year ?? '', {
      series: mediaType === 'tv',
      imdbId,
    })

    const providers = panels
      .map((panel) => ({
        id: panel.id,
        name: panel.name,
        note: panel.note,
        total: panel.total,
        mirrors: panel.mirrors
          .filter((mirror) => isHttpUrl(mirror.url))
          .slice(0, MAX_MIRRORS_PER_PROVIDER)
          .map((mirror) => ({
            quality: mirror.quality,
            sizeText: mirror.sizeText,
            sizeBytes: mirror.sizeBytes,
            url: mirror.url,
            ...(mirror.meta ? { meta: mirror.meta } : {}),
          })),
      }))
      .filter((provider) => provider.mirrors.length > 0)

    const slug = buildTitleSlug({
      title,
      originalTitle: rawDetails.original_title || rawDetails.original_name,
      mediaType,
      id,
    })

    return NextResponse.json(
      {
        title: { id, media_type: mediaType, slug, title, year },
        providers,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=900, stale-while-revalidate=3600',
        },
      }
    )
  } catch (error) {
    console.error('[telegram] downloads resolve failed', mediaType, id, error)
    return NextResponse.json(
      { error: 'downloads_unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
