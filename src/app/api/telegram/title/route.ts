import { NextRequest, NextResponse } from 'next/server'
import { parseTitleSlug, type MediaType } from '@/lib/telegram/slug'
import { resolveTitleCard } from '@/lib/telegram/titleCard'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const rawSlug = params.get('slug')
  let mediaType: MediaType | null = null
  let id: number | null = null

  if (rawSlug) {
    const parsed = parseTitleSlug(rawSlug)
    if (!parsed) {
      return NextResponse.json({ error: 'invalid_slug' }, { status: 400, headers: noStore })
    }
    mediaType = parsed.mediaType
    id = parsed.id
  } else {
    const media = params.get('media')
    const rawId = params.get('id') || ''
    if ((media !== 'movie' && media !== 'tv') || !/^\d{1,9}$/.test(rawId)) {
      return NextResponse.json({ error: 'invalid_title' }, { status: 400, headers: noStore })
    }
    mediaType = media
    id = Number(rawId)
  }

  try {
    const result = await resolveTitleCard(mediaType, id)
    if (!result.ok) {
      if (result.reason === 'not_found') {
        return NextResponse.json({ error: 'not_found' }, { status: 404, headers: noStore })
      }
      return NextResponse.json({ error: 'title_unavailable' }, { status: 503, headers: noStore })
    }
    return NextResponse.json(
      { card: result.card },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
        },
      }
    )
  } catch (error) {
    console.error('[telegram] title resolve failed', error)
    return NextResponse.json({ error: 'title_unavailable' }, { status: 503, headers: noStore })
  }
}
