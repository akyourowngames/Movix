import { NextResponse, type NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { normalizeAdminFeedbackUpdate } from '@/lib/feedback'
import { readJsonBody } from '@/lib/watchPartyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const schemaMissing = (message: string) =>
  /does not exist|schema cache|PGRST202|42P01/i.test(message)

export async function GET(request: NextRequest) {
  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  }

  const limitParam = Number(request.nextUrl.searchParams.get('limit'))
  const offsetParam = Number(request.nextUrl.searchParams.get('offset'))
  const pLimit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : 100
  const pOffset = Number.isInteger(offsetParam) && offsetParam >= 0 ? offsetParam : 0

  const { data, error } = await supabase.rpc('feedback_list', {
    p_limit: pLimit,
    p_offset: pOffset,
  })

  if (error) {
    if (error.code === '42501' || /not_admin/i.test(error.message || '')) {
      const { data: userData } = await supabase.auth.getUser()
      return NextResponse.json(
        { error: userData.user ? 'forbidden' : 'unauthorized' },
        { status: userData.user ? 403 : 401 }
      )
    }
    if (schemaMissing(error.message || '') || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'feedback_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'feedback_unavailable' }, { status: 500 })
  }

  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: NextRequest) {
  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  }

  const body = await readJsonBody<unknown>(request)
  const normalized = normalizeAdminFeedbackUpdate(body)
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 })
  }

  const update = normalized.data
  const { data, error } = await supabase.rpc('feedback_admin_update', {
    p_id: update.id,
    p_status: update.status,
    p_public_title: update.public_title,
    p_public_title_hi: update.public_title_hi,
    p_public_note: update.public_note,
    p_is_public: update.is_public,
    p_release_id: update.release_id,
  })

  if (error) {
    if (error.code === '42501' || /not_admin/i.test(error.message || '')) {
      const { data: userData } = await supabase.auth.getUser()
      return NextResponse.json(
        { error: userData.user ? 'forbidden' : 'unauthorized' },
        { status: userData.user ? 403 : 401 }
      )
    }
    if (/not_found/i.test(error.message || '')) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
    if (/invalid_status|invalid_public_title/i.test(error.message || '')) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    if (error.code === '23514') {
      return NextResponse.json({ error: 'invalid_public_text' }, { status: 400 })
    }
    if (schemaMissing(error.message || '') || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'feedback_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'request_failed' }, { status: 500 })
  }

  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}
