'use client'

import { useCallback, useEffect, useState } from 'react'
import { initializeSupabase } from '@/lib/supabase/client'
import type {
  GamificationProfile,
  LeaderboardPayload,
  LeaderboardScope,
} from '@/lib/gamification'

export const useLeaderboard = (active: boolean, signedIn: boolean) => {
  const [scope, setScope] = useState<LeaderboardScope>('weekly')
  const [payload, setPayload] = useState<LeaderboardPayload | null>(null)
  const [level, setLevel] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(
    async (nextScope: LeaderboardScope) => {
      setLoading(true)
      setError(false)
      try {
        const supabase = await initializeSupabase()
        if (!supabase) throw new Error('not_configured')

        const boardRes = await supabase.rpc('gamification_leaderboard', {
          p_scope: nextScope,
          p_limit: 50,
        })
        if (boardRes.error) throw new Error(boardRes.error.message)
        setPayload(boardRes.data as unknown as LeaderboardPayload)

        if (signedIn) {
          const profileRes = await supabase.rpc('gamification_profile')
          if (profileRes.data) {
            setLevel((profileRes.data as unknown as GamificationProfile).level)
          }
        }
      } catch {
        setError(true)
      } finally {
        setLoading(false)
      }
    },
    [signedIn]
  )

  useEffect(() => {
    if (!active) return
    void load(scope)
  }, [active, scope, load])

  const reload = useCallback(() => {
    void load(scope)
  }, [load, scope])

  return { scope, setScope, payload, level, loading, error, reload }
}
