import { NextRequest, NextResponse } from 'next/server'
import { getHostConfig, parseEmbedTarget } from '@/lib/embed-hosts'
import { fetchEmbedUpstream } from '@/lib/embed-upstream'
import { sanitizeEmbedHtml } from '@/lib/sanitize-embed'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const MAX_HTML_BYTES = 2 * 1024 * 1024
const CSP = "sandbox allow-scripts allow-forms allow-modals allow-presentation; frame-ancestors 'self'"

const fail = (status: 'upstream' | 'timeout' | 'blocked') =>
  new NextResponse(null, {
    status: status === 'blocked' ? 400 : 502,
    headers: { 'x-embed-status': status, 'cache-control': 'no-store' },
  })

async function readHtmlCapped(response: Response, limit: number): Promise<{ html: string; truncated: boolean }> {
  if (!response.body) {
    const text = await response.text()
    return { html: text.slice(0, limit), truncated: text.length > limit }
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  let truncated = false
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value?.byteLength) continue
    const remaining = limit - total
    if (remaining <= 0) {
      truncated = true
      await reader.cancel().catch(() => undefined)
      break
    }
    if (value.byteLength > remaining) {
      chunks.push(value.subarray(0, remaining))
      total += remaining
      truncated = true
      await reader.cancel().catch(() => undefined)
      break
    }
    chunks.push(value)
    total += value.byteLength
    if (total === limit) {
      truncated = true
      await reader.cancel().catch(() => undefined)
      break
    }
  }
  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  let html = new TextDecoder('utf-8').decode(combined)
  if (truncated) {
    const floor = Math.max(0, html.length - 65_536)
    const close = html.lastIndexOf('</')
    const gt = close > floor ? html.indexOf('>', close) : -1
    if (gt >= 0 && gt < html.length) html = html.slice(0, gt + 1)
    else {
      const lastGt = html.lastIndexOf('>')
      if (lastGt > 0) html = html.slice(0, lastGt + 1)
    }
  }
  return { html, truncated }
}

export async function GET(request: NextRequest) {
  const target = parseEmbedTarget(request.nextUrl.searchParams.get('u'))
  if (!target) return fail('blocked')

  const upstream = await fetchEmbedUpstream(target, {
    userAgent: request.headers.get('user-agent') || '',
    spoofReferer: getHostConfig(target.hostname).spoofReferer,
  })
  if ('error' in upstream) return fail(upstream.error)

  const { response, url, host } = upstream
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (!response.ok || contentType !== 'text/html') {
    await response.body?.cancel().catch(() => undefined)
    return fail('upstream')
  }

  let html: string
  try {
    html = (await readHtmlCapped(response, MAX_HTML_BYTES)).html
  } catch {
    return fail('timeout')
  }

  const config = getHostConfig(host)
  const body = sanitizeEmbedHtml(html, url.toString(), {
    rewriteAssets: config.rewriteAssets,
    blockTopNav: config.blockTopNav,
  })

  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, s-maxage=120, stale-while-revalidate=600',
      'x-embed-status': 'ok',
      'content-security-policy': CSP,
      'x-content-type-options': 'nosniff',
    },
  })
}
