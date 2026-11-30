'use client'

import type { Database } from './types'
import type { createBrowserClient } from '@supabase/ssr'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

type BrowserClient = ReturnType<typeof createBrowserClient<Database>>

let browserClient: BrowserClient | null = null
let browserClientPromise: Promise<BrowserClient | null> | null = null

export const initializeSupabase = (): Promise<BrowserClient | null> => {
  if (!supabaseUrl || !supabaseKey) return Promise.resolve(null)
  if (browserClient) return Promise.resolve(browserClient)
  if (!browserClientPromise) {
    browserClientPromise = import('@supabase/ssr')
      .then(({ createBrowserClient }) => {
        browserClient = createBrowserClient<Database>(supabaseUrl, supabaseKey)
        return browserClient
      })
      .catch((error: unknown) => {
        browserClientPromise = null
        throw error
      })
  }
  return browserClientPromise
}

export const getSupabase = () => browserClient
