import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'

// Server-only. Service role bypasses RLS; never import this from a client component.
export const createAdminSupabaseClient = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'X-Client-Info': 'cinehindi-download-health-check' } },
  })
}
