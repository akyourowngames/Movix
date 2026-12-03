import type { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rateLimit'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isSameOrigin, jsonNoStore } from '@/lib/watchPartyServer'
import { parseSessionStartBody } from '@/lib/gamification'
import {
  gamificationErrorResponse,
  ipHash,
  resolveRuntimeSeconds,
} from '@/lib/gamificationServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'gam_start', 10, 60_000)
  if (limited) return limited
  if (!isSameOrigin(request)) return jsonNoStore({ error: 'invalid_request' }, { status: 403 })

  const supabase = createServerSupabaseClient()
  if (!supabase) return jsonNoStore({ error: 'not_configured' }, { status: 503 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return jsonNoStore({ error: 'auth_required' }, { status: 401 })

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return jsonNoStore({ error: 'invalid_request' }, { status: 400 })
  }

  const parsed = parseSessionStartBody(raw)
  if (!parsed.ok) return jsonNoStore({ error: parsed.error }, { status: 400 })
  const body = parsed.value

  if (body.verification === 'iframe_presence' && process.env.GAMIFICATION_IFRAME_XP === 'off') {
    return jsonNoStore({ error: 'iframe_xp_disabled' }, { status: 400 })
  }

  const runtime = await resolveRuntimeSeconds(
    body.mediaType,
    body.tmdbId,
    body.season,
    body.episode
  )

  const { data, error } = await supabase.rpc('gamification_start_session', {
    p_media_type: body.mediaType,
    p_tmdb_id: body.tmdbId,
    p_season: body.season,
    p_episode: body.episode,
    p_title: body.title,
    p_poster_path: body.posterPath,
    p_server: body.server,
    p_runtime_seconds: runtime.seconds,
    p_verification: body.verification,
    p_ip_hash: ipHash(request, user.id),
  })

  if (error) return gamificationErrorResponse(error.message)
  return jsonNoStore(data)
}
