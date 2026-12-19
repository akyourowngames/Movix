import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/'
const SIZE_PATTERN = /^(w45|w92|w154|w185|w300|w342|w500|w780|w1280|h632|original)$/
const PATH_PATTERN = /^\/[A-Za-z0-9._-]{1,160}$/

export async function GET(request: NextRequest) {
  const size = request.nextUrl.searchParams.get('size') || ''
  const path = request.nextUrl.searchParams.get('path') || ''
  if (!SIZE_PATTERN.test(size) || !PATH_PATTERN.test(path)) {
    return new NextResponse(null, { status: 400 })
  }

  try {
    const upstream = await fetch(`${TMDB_IMAGE_BASE}${size}${path}`, {
      next: { revalidate: 31_536_000 },
    })
    if (!upstream.ok || !upstream.body) {
      return new NextResponse(null, { status: upstream.status === 404 ? 404 : 502 })
    }
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
        'Cache-Control': 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800',
      },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
