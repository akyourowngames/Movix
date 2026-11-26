import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getTitleBasics } from '@/lib/tmdb'
import { assertPublicUrl, USER_AGENT } from '@/lib/safeUrl'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const CONCURRENCY = 8
const DEFAULT_LIMIT = 100
const MAX_LIMIT = 200
const PROBE_TIMEOUT_MS = 8_000
const DEADLINE_MS = 45_000

type DueRow = Database['public']['Functions']['downloads_due_for_check']['Returns'][number]

interface ProbeResult {
  ok: boolean
  status: number | null
  latencyMs: number
}

const safeEqual = (left: string, right: string) => {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

const isAuthorized = (request: NextRequest) => {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = request.headers.get('authorization') || ''
  if (!header.startsWith('Bearer ')) return false
  return safeEqual(header.slice(7).trim(), secret)
}

const decodeUrl = (urlB64: string) => {
  try {
    const decoded = Buffer.from(urlB64, 'base64').toString('utf8').trim()
    const url = new URL(decoded)
    return url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

const probe = async (target: URL | null): Promise<ProbeResult> => {
  const startedAt = Date.now()
  if (!target) return { ok: false, status: null, latencyMs: 0 }

  let current = target
  try {
    for (let hop = 0; hop <= 5; hop += 1) {
      if (current.protocol !== 'https:') {
        return { ok: false, status: null, latencyMs: Date.now() - startedAt }
      }
      await assertPublicUrl(current)

      const response = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: '*/*',
          Range: 'bytes=0-0',
        },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      })

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location')
        if (!location) {
          return { ok: false, status: response.status, latencyMs: Date.now() - startedAt }
        }
        current = new URL(location, current)
        continue
      }

      await response.body?.cancel()
      const ok = (response.status >= 200 && response.status < 300) || response.status === 416
      return { ok, status: response.status, latencyMs: Date.now() - startedAt }
    }

    return { ok: false, status: null, latencyMs: Date.now() - startedAt }
  } catch {
    return { ok: false, status: null, latencyMs: Date.now() - startedAt }
  }
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] as string
  )

const notifyTitleExhausted = async (mediaType: 'movie' | 'tv', titleId: number) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (!token || !chatId) return 'not_configured' as const

  const basics = await getTitleBasics(mediaType, String(titleId)).catch(() => null)
  const name = String(basics?.title || basics?.name || `${mediaType} ${titleId}`)
  const base = (process.env.DOWNLOAD_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(
    /\/$/,
    ''
  )
  const pageUrl = base ? `${base}/downloads/${mediaType}/${titleId}` : ''

  const text = [
    '⚠️ <b>Download links exhausted</b>',
    `${escapeHtml(name)} (${mediaType} ${titleId}) has 0 working links.`,
    'Manual re-up required. Rows were kept for audit.',
    pageUrl ? `<a href="${escapeHtml(pageUrl)}">Open download page</a>` : '',
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    return response.ok ? ('sent' as const) : ('failed' as const)
  } catch {
    return 'failed' as const
  }
}

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }

  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json(
      { error: 'supabase_service_role_not_configured' },
      { status: 503, headers }
    )
  }

  const requested = Number(request.nextUrl.searchParams.get('limit'))
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), MAX_LIMIT)
    : DEFAULT_LIMIT

  const startedAt = Date.now()
  const deadline = startedAt + DEADLINE_MS

  try {
    const { data, error } = await supabase.rpc('downloads_due_for_check', { p_limit: limit })
    if (error) throw error

    const rows = (data ?? []) as DueRow[]
    const stats = { checked: 0, healthy: 0, failed: 0, flips: 0, writeErrors: 0 }
    const droppedTitles = new Set<string>()
    let cursor = 0

    const workers = Array.from({ length: Math.min(CONCURRENCY, rows.length) }, async () => {
      while (Date.now() < deadline) {
        const index = cursor
        cursor += 1
        if (index >= rows.length) return

        const row = rows[index]
        const result = await probe(decodeUrl(row.url_b64))
        stats.checked += 1
        if (result.ok) stats.healthy += 1
        else stats.failed += 1

        const { error: healthError } = await supabase.from('links_health').insert({
          download_id: row.download_id,
          result: result.ok ? 'ok' : 'dead',
          latency_ms: result.latencyMs,
        })
        if (healthError) {
          stats.writeErrors += 1
          continue
        }

        if (result.ok) {
          const { error: updateError } = await supabase
            .from('downloads')
            .update({ status: 'ok', verified_at: new Date().toISOString() })
            .eq('id', row.download_id)
          if (updateError) stats.writeErrors += 1
          continue
        }

        const { data: recent } = await supabase
          .from('links_health')
          .select('result')
          .eq('download_id', row.download_id)
          .order('checked_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(2)

        const consecutive =
          recent?.length === 2 && recent.every((entry) => entry.result === 'dead')
        if (!consecutive) continue

        const { error: deadError } = await supabase
          .from('downloads')
          .update({ status: 'dead' })
          .eq('id', row.download_id)
          .in('status', ['ok', 'unverified'])
        if (deadError) {
          stats.writeErrors += 1
          continue
        }

        stats.flips += 1
        if (row.media_type === 'movie' || row.media_type === 'tv') {
          droppedTitles.add(`${row.media_type}:${row.title_id}`)
        }
      }
    })

    await Promise.all(workers)

    let alerts = 0
    let alertFailures = 0
    let telegram: 'sent' | 'failed' | 'not_configured' | 'no_titles' = 'no_titles'

    for (const key of Array.from(droppedTitles)) {
      const [mediaType, rawId] = key.split(':')
      if (mediaType !== 'movie' && mediaType !== 'tv') continue
      const titleId = Number(rawId)

      const { count } = await supabase
        .from('downloads')
        .select('id', { count: 'exact', head: true })
        .eq('media_type', mediaType)
        .eq('title_id', titleId)
        .eq('status', 'ok')

      if ((count ?? 0) > 0) continue

      const outcome = await notifyTitleExhausted(mediaType, titleId)
      telegram = outcome
      if (outcome === 'sent') alerts += 1
      else if (outcome === 'failed') alertFailures += 1
    }

    return NextResponse.json(
      {
        ok: true,
        due: rows.length,
        checked: stats.checked,
        healthy: stats.healthy,
        failed: stats.failed,
        flipped_to_dead: stats.flips,
        write_errors: stats.writeErrors,
        alerts,
        alert_failures: alertFailures,
        telegram,
        elapsed_ms: Date.now() - startedAt,
        hit_limit: rows.length >= limit,
        deadline_reached: Date.now() >= deadline,
      },
      { headers }
    )
  } catch (error) {
    console.error(
      'health-check failed:',
      error instanceof Error ? error.message : 'unknown error'
    )
    return NextResponse.json({ error: 'health_check_failed' }, { status: 500, headers })
  }
}
