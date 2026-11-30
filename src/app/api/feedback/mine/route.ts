import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { data, error } = await supabase.rpc('feedback_mine')

  if (error) {
    if (error.code === '42501' || /auth_required/i.test(error.message || '')) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }
    if (/does not exist|schema cache|PGRST202|42P01/i.test(error.message || '')) {
      return NextResponse.json({ error: 'feedback_unavailable' }, { status: 503 })
    }
    return NextResponse.json({ error: 'request_failed' }, { status: 500 })
  }

  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}
