import { type NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import { isSameOrigin, jsonNoStore, readJsonBody } from '@/lib/watchPartyServer'
import { normalizeFeedback } from '@/lib/feedback'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'feedback', 5, 3_600_000)
  if (limited) return limited

  if (!isSameOrigin(request)) {
    return jsonNoStore({ error: 'forbidden_origin' }, { status: 403 })
  }

  const body = await readJsonBody<unknown>(request)
  const normalized = normalizeFeedback(body)
  if (!normalized.ok) {
    return jsonNoStore({ error: normalized.error }, { status: 400 })
  }

  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return jsonNoStore({ error: 'not_configured' }, { status: 503 })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return jsonNoStore({ error: 'auth_required' }, { status: 401 })
  }

  const feedback = normalized.data
  const { error } = await supabase.from('feedback').insert({
    user_id: user.id,
    rating: feedback.rating,
    categories: feedback.categories,
    wants_next: feedback.wants_next,
    loves: feedback.loves,
    contact_email: feedback.contact_email,
    page_path: feedback.page_path,
    guest_fingerprint: feedback.guest_fingerprint,
  })

  if (error) {
    if (/duplicate_feedback/i.test(error.message || '')) {
      return jsonNoStore({ error: 'duplicate_feedback' }, { status: 409 })
    }
    if (error.code === '42501' || /row-level security|violates.*policy/i.test(error.message || '')) {
      return jsonNoStore({ error: 'auth_required' }, { status: 401 })
    }
    if (error.code === 'PGRST202' || /does not exist|schema cache|42P01/i.test(error.message || '')) {
      return jsonNoStore({ error: 'feedback_unavailable' }, { status: 503 })
    }
    return jsonNoStore({ error: 'request_failed' }, { status: 500 })
  }

  return jsonNoStore({ ok: true }, { status: 201 })
}
