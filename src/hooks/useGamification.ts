'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { initializeSupabase } from '@/lib/supabase/client'
import type { GamificationProfile } from '@/lib/gamification'

export const useGamification = (userId: string | null | undefined) => {
  const [data, setData] = useState<GamificationProfile | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const refresh = useCallback(async () => {
    if (!userId) {
      setData(null)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const client = await initializeSupabase()
      if (!client) {
        setError('not_configured')
        return
      }
      const { data: payload, error: rpcError } = await client.rpc('gamification_profile')
      if (rpcError) {
        if (mountedRef.current) setError(rpcError.message)
        return
      }
      if (mountedRef.current) {
        setData(payload as unknown as GamificationProfile)
      }
    } catch {
      if (mountedRef.current) setError('request_failed')
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    mountedRef.current = true
    void refresh()
    return () => {
      mountedRef.current = false
    }
  }, [refresh])

  // XP earned during a watch session arrives while this tab was hidden.
  useEffect(() => {
    if (!userId) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, refresh])

  return { data, loading, error, refresh }
}
