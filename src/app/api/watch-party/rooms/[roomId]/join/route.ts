import { NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import {
  hashInviteToken,
  isValidInviteToken,
  validateDisplayName,
} from '@/lib/watchParty'
import {
  isSameOrigin,
  jsonNoStore,
  readJsonBody,
  rpcErrorResponse,
  UUID_PATTERN,
} from '@/lib/watchPartyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface JoinBody {
  inviteToken?: string
  displayName?: string
}

export async function POST(
  request: NextRequest,
  { params }: { params: { roomId: string } }
) {
  const limited = rateLimit(request, 'watch-party-join', 30, 60_000)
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

  const body = await readJsonBody<JoinBody>(request)
  if (!body || !isValidInviteToken(body.inviteToken)) {
    return jsonNoStore({ error: 'invalid_invite' }, { status: 400 })
  }

  let displayName: string | undefined
  if (typeof body.displayName === 'string' && body.displayName.trim()) {
    const validated = validateDisplayName(body.displayName)
    if (!validated.ok) {
      return jsonNoStore({ error: 'invalid_display_name' }, { status: 400 })
    }
    displayName = validated.value
  }

  // The room id is the server-issued UUID; the token hash gates membership.
  const inviteTokenHash = await hashInviteToken(body.inviteToken)
  const { data, error } = await supabase.rpc('watch_party_join_room', {
    p_room_id: params.roomId,
    p_invite_token_hash: inviteTokenHash,
    p_display_name: displayName ?? null,
  })

  if (error) return rpcErrorResponse(error.message)

  const result = data as {
    ok?: boolean
    status?: string
    membership?: Record<string, unknown>
    room?: Record<string, unknown>
  } | null

  if (result?.status === 'rate_limited') {
    return jsonNoStore({ ok: false, status: 'rate_limited' }, { status: 429 })
  }

  return jsonNoStore({
    ok: Boolean(result?.ok),
    status: result?.status ?? 'invalid',
    membership: result?.membership ?? null,
    room: result?.room ?? null,
  })
}
