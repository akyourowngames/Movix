import { NextResponse, type NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { readJsonBody } from '@/lib/watchPartyServer'
import {
  normalizeAnnouncementAdminCreate,
  normalizeAnnouncementAdminDelete,
  normalizeAnnouncementAdminUpdate,
  parseAdminAnnouncements,
  type AnnouncementAdminList,
} from '@/lib/announcements'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const schemaMissing = (message: string) =>
  /does not exist|schema cache|PGRST202|42P01/i.test(message)

const isAdminError = (error: { code?: string; message?: string }) =>
  error.code === '42501' || /not_admin/i.test(error.message || '')

const isValidationError = (error: { code?: string; message?: string }) =>
  error.code === '22023' ||
  error.code === '23514' ||
  /invalid_title|invalid_body|invalid_audience|invalid_user_ids|unknown_user_ids|invalid_window|not_found/i.test(
    error.message || ''
  )

const validationErrorCode = (error: { message?: string }) => {
  const match = /(invalid_title|invalid_body|invalid_audience|invalid_user_ids|unknown_user_ids|invalid_window|not_found)/i.exec(
    error.message || ''
  )
  return match ? match[1].toLowerCase() : 'invalid_request'
}

const forbidden = async (supabase: ReturnType<typeof createServerSupabaseClient>) => {
  const { data: userData } = await supabase!.auth.getUser()
  return NextResponse.json(
    { error: userData.user ? 'forbidden' : 'unauthorized' },
    { status: userData.user ? 403 : 401 }
  )
}

export async function GET() {
  const supabase = createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'not_configured' }, { status: 503 })

  const { data, error } = await supabase.rpc('announcement_admin_list', { p_limit: 200 })

  if (error) {
    if (isAdminError(error)) return forbidden(supabase)
    if (schemaMissing(error.message || '') || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'announcements_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'announcements_unavailable' }, { status: 500 })
  }

  const payload = parseAdminAnnouncements(data)
  const result: AnnouncementAdminList = { items: payload }
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const supabase = createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'not_configured' }, { status: 503 })

  const body = await readJsonBody<unknown>(request)
  const normalized = normalizeAnnouncementAdminCreate(body)
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 })
  }

  const input = normalized.data
  const { data, error } = await supabase.rpc('announcement_admin_create', {
    p_title: input.title,
    p_title_hi: input.title_hi,
    p_body: input.body,
    p_body_hi: input.body_hi,
    p_audience: input.audience,
    p_user_ids: input.user_ids,
    p_starts_at: input.starts_at,
    p_ends_at: input.ends_at,
    p_pinned: input.pinned,
  })

  if (error) {
    if (isAdminError(error)) return forbidden(supabase)
    if (isValidationError(error)) {
      return NextResponse.json({ error: validationErrorCode(error) }, { status: 400 })
    }
    if (schemaMissing(error.message || '') || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'announcements_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'request_failed' }, { status: 500 })
  }

  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: NextRequest) {
  const supabase = createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'not_configured' }, { status: 503 })

  const body = await readJsonBody<unknown>(request)
  const normalized = normalizeAnnouncementAdminUpdate(body)
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 })
  }

  const input = normalized.data
  const { data, error } = await supabase.rpc('announcement_admin_update', {
    p_id: input.id,
    p_title: input.title,
    p_title_hi: input.title_hi,
    p_body: input.body,
    p_body_hi: input.body_hi,
    p_audience: input.audience,
    p_user_ids: input.user_ids,
    p_starts_at: input.starts_at,
    p_ends_at: input.ends_at,
    p_pinned: input.pinned,
    p_bump_version: input.bump_version,
  })

  if (error) {
    if (isAdminError(error)) return forbidden(supabase)
    if (isValidationError(error)) {
      return NextResponse.json({ error: validationErrorCode(error) }, { status: 400 })
    }
    if (schemaMissing(error.message || '') || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'announcements_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'request_failed' }, { status: 500 })
  }

  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

export async function DELETE(request: NextRequest) {
  const supabase = createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'not_configured' }, { status: 503 })

  const body = await readJsonBody<unknown>(request)
  const normalized = normalizeAnnouncementAdminDelete(body)
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('announcement_admin_delete', {
    p_id: normalized.data.id,
  })

  if (error) {
    if (isAdminError(error)) return forbidden(supabase)
    if (/not_found/.test(error.message || '')) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
    if (schemaMissing(error.message || '') || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'announcements_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'request_failed' }, { status: 500 })
  }

  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}