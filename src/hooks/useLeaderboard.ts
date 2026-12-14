'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { initializeSupabase } from '@/lib/supabase/client'
import type {
  GamificationProfile,
  LeaderboardPayload,
  LeaderboardScope,
} from '@/lib/gamification'

export const useLeaderboard = (active: boolean, signedIn: boolean) => {
  const [scope, setScope] = useState<LeaderboardScope>('weekly')
  const [division, setDivision] = useState<number | null>(null)
  const [payload, setPayload] = useState<LeaderboardPayload | null>(null)
  const [level, setLevel] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const autoSwitched = useRef(false)

  const load = useCallback(
    async (nextScope: LeaderboardScope, nextDivision: number | null) => {
      setLoading(true)
      setError(false)
      try {
        const supabase = await initializeSupabase()
        if (!supabase) throw new Error('not_configured')

        const boardRes = await supabase.rpc('gamification_leaderboard', {
          p_scope: nextScope,
          p_limit: 50,
          p_division: nextDivision,
        })
        if (boardRes.error) throw new Error(boardRes.error.message)
        const data = boardRes.data as unknown as LeaderboardPayload
        setPayload(data)

        // A quiet week should not look broken; fall back to all-time once.
        if (
          !autoSwitched.current &&
          nextScope === 'weekly' &&
          Array.isArray(data?.rows) &&
          data.rows.length === 0
        ) {
          autoSwitched.current = true
          setScope('all')
          return
        }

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
    void load(scope, division)
  }, [active, scope, division, load])

  const reload = useCallback(() => {
    void load(scope, division)
  }, [load, scope, division])

  return { scope, setScope, division, setDivision, payload, level, loading, error, reload }
}
