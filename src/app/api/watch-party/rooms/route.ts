import { NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import {
  generateInviteToken,
  hashInviteToken,
  validateCapacity,
  validateTtlMinutes,
  WATCH_PARTY_LIMITS,
} from '@/lib/watchParty'
import {
  buildInvitePath,
  isSameOrigin,
  jsonNoStore,
  readJsonBody,
  rpcErrorResponse,
} from '@/lib/watchPartyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface CreateRoomBody {
  tmdbId?: number | string
  mediaType?: string
  title?: string
  backdropPath?: string | null
  season?: number | string | null
  episode?: number | string | null
  capacity?: number | string
  ttlMinutes?: number | string
}

const positiveInt = (value: unknown): number | null => {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'watch-party-create', 6, 60_000)
  if (limited) return limited

  if (!isSameOrigin(request)) {
    return jsonNoStore({ error: 'forbidden_origin' }, { status: 403 })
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

  const body = await readJsonBody<CreateRoomBody>(request)
  if (!body) return jsonNoStore({ error: 'invalid_json' }, { status: 400 })

  const tmdbId = positiveInt(body.tmdbId)
  if (!tmdbId) return jsonNoStore({ error: 'invalid_tmdb_id' }, { status: 400 })

  const mediaType = body.mediaType === 'tv' ? 'tv' : body.mediaType === 'movie' ? 'movie' : null
  if (!mediaType) return jsonNoStore({ error: 'invalid_media_type' }, { status: 400 })

  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (!title || title.length > WATCH_PARTY_LIMITS.titleMaxLength) {
    return jsonNoStore({ error: 'invalid_title' }, { status: 400 })
  }

  const backdropPath =
    typeof body.backdropPath === 'string' && body.backdropPath.trim()
      ? body.backdropPath.trim().slice(0, WATCH_PARTY_LIMITS.backdropMaxLength)
      : null

  let season: number | null = null
  let episode: number | null = null
  if (mediaType === 'tv') {
    season = positiveInt(body.season)
    episode = positiveInt(body.episode)
    if (!season || !episode) {
      return jsonNoStore({ error: 'invalid_episode_context' }, { status: 400 })
    }
  }

  const capacity = validateCapacity(body.capacity ?? WATCH_PARTY_LIMITS.defaultCapacity)
  if (!capacity.ok) return jsonNoStore({ error: 'invalid_capacity' }, { status: 400 })

  const ttl = validateTtlMinutes(body.ttlMinutes)
  if (!ttl.ok) return jsonNoStore({ error: 'invalid_ttl' }, { status: 400 })

  // 256-bit token; only its SHA-256 hash leaves the server process.
  const inviteToken = generateInviteToken()
  const inviteTokenHash = await hashInviteToken(inviteToken)

  const { data, error } = await supabase.rpc('watch_party_create_room', {
    p_invite_token_hash: inviteTokenHash,
    p_tmdb_id: tmdbId,
    p_media_type: mediaType,
    p_title: title,
    p_backdrop_path: backdropPath,
    p_season: season,
    p_episode: episode,
    p_capacity: capacity.value,
    p_ttl_minutes: ttl.value,
  })

  if (error) return rpcErrorResponse(error.message)

  const result = data as {
    ok?: boolean
    host_name?: string
    room?: Record<string, unknown>
  } | null

  if (!result?.ok || !result.room || typeof result.room.id !== 'string') {
    return jsonNoStore({ error: 'request_failed' }, { status: 500 })
  }

  return jsonNoStore({
    ok: true,
    room: result.room,
    hostName: result.host_name ?? 'Host',
    inviteToken,
    invitePath: buildInvitePath(result.room.id, inviteToken),
  })
}
