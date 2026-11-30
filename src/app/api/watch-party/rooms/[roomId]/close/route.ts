import { NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import {
  isSameOrigin,
  jsonNoStore,
  rpcErrorResponse,
  UUID_PATTERN,
} from '@/lib/watchPartyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(
  request: NextRequest,
  { params }: { params: { roomId: string } }
) {
  const limited = rateLimit(request, 'watch-party-close', 10, 60_000)
  if (limited) return limited

  if (!isSameOrigin(request)) {
    return jsonNoStore({ error: 'forbidden_origin' }, { status: 403 })
  }

  if (!UUID_PATTERN.test(params.roomId)) {
    return jsonNoStore({ ok: false, status: 'invalid' }, { status: 404 })
  }

  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return jsonNoStore({ error: 'supabase_not_configured' }, { status: 503 })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return jsonNoStore({ error: 'auth_required' }, { status: 401 })
  }

  const { data, error } = await supabase.rpc('watch_party_close_room', {
    p_room_id: params.roomId,
  })

  if (error) return rpcErrorResponse(error.message)

  const result = data as { ok?: boolean; error?: string } | null
  if (result?.error === 'not_host') {
    return jsonNoStore({ ok: false, error: 'not_host' }, { status: 403 })
  }
  if (!result?.ok) {
    return jsonNoStore({ ok: false, error: result?.error ?? 'request_failed' }, { status: 400 })
  }

  return jsonNoStore({ ok: true })
}
