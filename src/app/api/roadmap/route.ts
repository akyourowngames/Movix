import { NextResponse, type NextRequest } from 'next/server'
import { fetchRoadmap } from '@/lib/roadmapServer'
import { isRoadmapItemStatus } from '@/lib/roadmap'
import { UUID_PATTERN } from '@/lib/feedback'
import { readJsonBody } from '@/lib/watchPartyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const RELEASE_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{2,63}$/

const unavailable = () =>
  NextResponse.json({ error: 'roadmap_unavailable' }, { status: 503 })

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const releaseId = params.get('release_id')
  const status = params.get('status')
  const limit = Number(params.get('limit') || 50)

  if (releaseId && !RELEASE_ID_PATTERN.test(releaseId)) {
    return NextResponse.json({ error: 'invalid_release_id' }, { status: 400 })
  }
  if (status && !isRoadmapItemStatus(status)) {
    return NextResponse.json({ error: 'invalid_status' }, { status: 400 })
  }

  const payload = await fetchRoadmap({
    releaseId,
    status,
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 50,
  })
  if (!payload) return unavailable()

  return NextResponse.json(payload, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  })
}

export async function POST(request: NextRequest) {
  const body = await readJsonBody<unknown>(request)
  if (typeof body !== 'object' || body === null) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }

  const record = body as Record<string, unknown>
  const fingerprint =
    typeof record.guest_fingerprint === 'string' && UUID_PATTERN.test(record.guest_fingerprint)
      ? record.guest_fingerprint.toLowerCase()
      : null

  const payload = await fetchRoadmap({ fingerprint })
  if (!payload) return unavailable()

  return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } })
}
