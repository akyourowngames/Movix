import { NextRequest, NextResponse } from 'next/server'
import { getHostConfig, parseEmbedTarget } from '@/lib/embed-hosts'
import { fetchEmbedUpstream } from '@/lib/embed-upstream'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const fail = (status: 'upstream' | 'timeout' | 'blocked') =>
  new NextResponse(null, {
    status: status === 'blocked' ? 400 : 502,
    headers: { 'x-embed-status': status, 'cache-control': 'no-store' },
  })

export async function GET(request: NextRequest) {
  const target = parseEmbedTarget(request.nextUrl.searchParams.get('u'))
  if (!target) return fail('blocked')

  const upstream = await fetchEmbedUpstream(target, {
    userAgent: request.headers.get('user-agent') || '',
    spoofReferer: getHostConfig(target.hostname).spoofReferer,
    alwaysReferer: true,
    range: request.headers.get('range'),
  })
  if ('error' in upstream) return fail(upstream.error)

  const { response } = upstream
  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  if ((!response.ok && response.status !== 206) || !response.body || /^(text\/html|application\/xhtml\+xml)/.test(contentType)) {
    await response.body?.cancel().catch(() => undefined)
    return fail('upstream')
  }

  const headers = new Headers({
    'content-type': response.headers.get('content-type') || 'application/octet-stream',
    'cache-control': 'public, max-age=86400, immutable',
    'content-security-policy': "default-src 'none'; sandbox",
    'x-embed-status': 'ok',
    'x-content-type-options': 'nosniff',
  })
  const passthrough = ['content-length', 'content-range', 'accept-ranges', 'content-encoding']
  for (const name of passthrough) {
    const value = response.headers.get(name)
    if (value) headers.set(name, value)
  }

  return new NextResponse(response.body, {
    status: response.status === 206 ? 206 : 200,
    headers,
  })
}
