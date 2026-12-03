import type { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rateLimit'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isSameOrigin, jsonNoStore } from '@/lib/watchPartyServer'
import { parseEndBody } from '@/lib/gamification'
import { gamificationErrorResponse } from '@/lib/gamificationServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'gam_end', 40, 60_000)
  if (limited) return limited
  if (!isSameOrigin(request)) return jsonNoStore({ error: 'invalid_request' }, { status: 403 })

  const supabase = createServerSupabaseClient()
  if (!supabase) return jsonNoStore({ error: 'not_configured' }, { status: 503 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return jsonNoStore({ error: 'auth_required' }, { status: 401 })

  // Accepts both application/json and the text/plain blob sent by sendBeacon.
  let raw: unknown = null
  const text = await request.text()
  if (text) {
    try {
      raw = JSON.parse(text)
    } catch {
      raw = null
    }
  }

  const parsed = parseEndBody(raw)
  if (!parsed.ok) return jsonNoStore({ error: parsed.error }, { status: 400 })

  const { data, error } = await supabase.rpc('gamification_end_session', {
    p_session_id: parsed.value.sessionId,
    p_reason: parsed.value.reason,
  })

  if (error) return gamificationErrorResponse(error.message)
  return jsonNoStore(data)
}
