import { NextResponse, type NextRequest } from 'next/server'
import { parseTitleSlug } from '@/lib/telegram/slug'
import { recordClick } from '@/lib/telegram/redis'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: { slug: string } }
) {
  const parsed = parseTitleSlug(context.params.slug || '')
  if (!parsed) {
    return new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  }

  const params = request.nextUrl.searchParams
  const fromTelegram =
    params.get('utm_source') === 'telegram' && params.get('utm_medium') === 'bot'

  if (fromTelegram) {
    try {
      await recordClick('watch')
    } catch (error) {
      console.error('[telegram] watch click tracking failed', error)
    }
  }

  const target = new URL(
    parsed.mediaType === 'tv' ? `/tv/${parsed.id}` : `/movie/${parsed.id}`,
    request.nextUrl.origin
  )
  return NextResponse.redirect(target, 302)
}
