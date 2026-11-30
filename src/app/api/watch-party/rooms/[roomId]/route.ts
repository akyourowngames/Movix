import { NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import { hashInviteToken, isValidInviteToken } from '@/lib/watchParty'
import {
  inviteTokenFromRequest,
  jsonNoStore,
  rpcErrorResponse,
  UUID_PATTERN,
} from '@/lib/watchPartyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Token-gated invite preview. Works for signed-out visitors so the invite page
 * can show the title, capacity and expired/full/closed state before login.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { roomId: string } }
) {
  const limited = rateLimit(request, 'watch-party-preview', 60, 60_000)
  if (limited) return limited

  if (!UUID_PATTERN.test(params.roomId)) {
    return jsonNoStore({ ok: false, status: 'invalid' }, { status: 404 })
  }

  const inviteToken = inviteTokenFromRequest(request)
  if (!isValidInviteToken(inviteToken)) {
    return jsonNoStore({ error: 'invalid_invite' }, { status: 400 })
  }

  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return jsonNoStore({ error: 'supabase_not_configured' }, { status: 503 })
  }

  const inviteTokenHash = await hashInviteToken(inviteToken)
  const { data, error } = await supabase.rpc('watch_party_resolve_invite', {
    p_room_id: params.roomId,
    p_invite_token_hash: inviteTokenHash,
  })

  if (error) return rpcErrorResponse(error.message)

  const result = data as {
    ok?: boolean
    status?: string
    room?: Record<string, unknown> | null
    host_name?: string
    member_count?: number
    is_member?: boolean
  } | null

  return jsonNoStore({
    ok: Boolean(result?.ok),
    status: result?.status ?? 'invalid',
    room: result?.room ?? null,
    hostName: result?.host_name ?? 'Host',
    memberCount: result?.member_count ?? 0,
    isMember: Boolean(result?.is_member),
  })
}
