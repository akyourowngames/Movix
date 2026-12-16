import { NextResponse } from 'next/server'
import { getBot } from '@/lib/telegram/bot'
import { pushTrendingToChannel } from '@/lib/telegram/channel'
import { isAuthorizedCron } from '@/lib/telegram/config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json(
      { ok: false, error: 'unauthorized' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    const bot = getBot()
    await bot.init()
    const result = await pushTrendingToChannel(bot.api)
    if (!result.ok) {
      return NextResponse.json(result, {
        status: result.reason === 'site_unavailable' ? 503 : 502,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[telegram] channel cron failed', error)
    return NextResponse.json(
      { ok: false, error: 'channel_cron_failed' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
