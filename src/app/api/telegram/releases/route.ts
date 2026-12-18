import { NextResponse } from 'next/server'
import { getBot } from '@/lib/telegram/bot'
import { pushReleaseDayToChannel } from '@/lib/telegram/releases'
import { isAuthorizedCron } from '@/lib/telegram/config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json(
      { ok: false, error: 'unauthorized' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const url = new URL(request.url)
  const date = url.searchParams.get('date') || undefined
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { ok: false, error: 'invalid_date' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }
  const dryRun =
    url.searchParams.get('dryRun') === '1' || url.searchParams.get('dryRun') === 'true'

  try {
    let api = null
    if (!dryRun) {
      const bot = getBot()
      await bot.init()
      api = bot.api
    }
    const result = await pushReleaseDayToChannel(api, { date, dryRun })
    if (!result.ok) {
      return NextResponse.json(result, {
        status: result.reason === 'site_unavailable' ? 503 : 502,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[telegram] releases cron failed', error)
    return NextResponse.json(
      { ok: false, error: 'releases_cron_failed' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
