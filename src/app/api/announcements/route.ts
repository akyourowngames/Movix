import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ items: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const { data, error } = await supabase.rpc('announcement_list', { p_limit: 20 })

  if (error) {
    return NextResponse.json({ items: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const items = (data as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) {
    return NextResponse.json({ items: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  return NextResponse.json({ items }, { headers: { 'Cache-Control': 'no-store' } })
}