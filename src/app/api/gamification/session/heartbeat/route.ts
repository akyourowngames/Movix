import type { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rateLimit'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isSameOrigin, jsonNoStore, readJsonBody } from '@/lib/watchPartyServer'
import { parseHeartbeatBody } from '@/lib/gamification'
import { gamificationErrorResponse } from '@/lib/gamificationServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'gam_beat', 40, 60_000)
  if (limited) return limited
  if (!isSameOrigin(request)) return jsonNoStore({ error: 'invalid_request' }, { status: 403 })

  const supabase = createServerSupabaseClient()
  if (!supabase) return jsonNoStore({ error: 'not_configured' }, { status: 503 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return jsonNoStore({ error: 'auth_required' }, { status: 401 })

  const parsed = parseHeartbeatBody(await readJsonBody(request))
  if (!parsed.ok) return jsonNoStore({ error: parsed.error }, { status: 400 })

  const { data, error } = await supabase.rpc('gamification_heartbeat', {
    p_session_id: parsed.value.sessionId,
    p_position_seconds: parsed.value.positionSeconds,
  })

  if (error) return gamificationErrorResponse(error.message)
  return jsonNoStore(data)
}
