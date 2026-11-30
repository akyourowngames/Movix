import { type NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import { isSameOrigin, jsonNoStore, readJsonBody } from '@/lib/watchPartyServer'
import { normalizeRoadmapVote } from '@/lib/feedback'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const schemaMissing = (message: string) =>
  /does not exist|schema cache|PGRST202|42P01/i.test(message)

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'roadmap-vote', 60, 3_600_000)
  if (limited) return limited

  if (!isSameOrigin(request)) {
    return jsonNoStore({ error: 'forbidden_origin' }, { status: 403 })
  }

  const body = await readJsonBody<unknown>(request)
  const normalized = normalizeRoadmapVote(body)
  if (!normalized.ok) {
    return jsonNoStore({ error: normalized.error }, { status: 400 })
  }

  const supabase = createServerSupabaseClient()
  if (!supabase) return jsonNoStore({ error: 'not_configured' }, { status: 503 })

  const { id, fingerprint } = normalized.data
  const { data, error } = await supabase.rpc('roadmap_vote', {
    p_feedback_id: id,
    p_fingerprint: fingerprint,
  })

  if (error) {
    const message = error.message || ''
    if (/vote_rate_limited/i.test(message)) {
      return jsonNoStore({ error: 'vote_rate_limited' }, { status: 429 })
    }
    if (/not_votable|invalid_identity/i.test(message)) {
      return jsonNoStore({ error: 'not_votable' }, { status: 400 })
    }
    if (schemaMissing(message) || error.code === 'PGRST202') {
      return jsonNoStore({ error: 'roadmap_unavailable' }, { status: 503 })
    }
    return jsonNoStore({ error: 'request_failed' }, { status: 500 })
  }

  return jsonNoStore(data)
}
