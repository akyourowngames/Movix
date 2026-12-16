import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getBot } from '@/lib/telegram/bot'
import { getTelegramConfig } from '@/lib/telegram/config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const safeEqual = (left: string, right: string): boolean => {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  try {
    const config = getTelegramConfig()
    const secret = request.headers.get('x-telegram-bot-api-secret-token') || ''
    if (!secret || !safeEqual(secret, config.webhookSecret)) {
      return NextResponse.json(
        { ok: false, error: 'unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const update = await request.json().catch(() => null)
    if (!update || typeof update !== 'object' || typeof (update as { update_id?: unknown }).update_id !== 'number') {
      return NextResponse.json(
        { ok: false, error: 'invalid_update' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const bot = getBot()
    await bot.init()
    await bot.handleUpdate(update as Parameters<typeof bot.handleUpdate>[0])
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[telegram] webhook failed', error)
    return NextResponse.json(
      { ok: false, error: 'webhook_failed' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}

export async function GET() {
  return NextResponse.json(
    { ok: true, service: 'cinehindi-telegram-bot', webhook: 'POST /api/telegram' },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
