import { NextResponse } from 'next/server'
import { redisPing } from '@/lib/telegram/redis'

export const dynamic = 'force-dynamic'

export async function GET() {
  const redis = await redisPing()
  const healthy = redis.ok
  return NextResponse.json(
    {
      ok: healthy,
      service: 'cinehindi-telegram-bot',
      redis,
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  )
}
