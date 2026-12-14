'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { initializeSupabase } from '@/lib/supabase/client'
import { WATCH_XP_EVENT, type GamificationProfile, type HeartbeatResponse } from '@/lib/gamification'

export const useGamification = (userId: string | null | undefined) => {
  const [data, setData] = useState<GamificationProfile | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const refresh = useCallback(
    async (silent = false) => {
      if (!userId) {
        setData(null)
        setError(null)
        return
      }

      if (!silent) setLoading(true)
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
        if (mountedRef.current && !silent) setLoading(false)
      }
    },
    [userId]
  )

  useEffect(() => {
    mountedRef.current = true
    void refresh()
    return () => {
      mountedRef.current = false
    }
  }, [refresh])

  // Seed from the last known profile so XP/level don't flash from zero.
  useEffect(() => {
    if (!userId) return
    try {
      const raw = localStorage.getItem(`movix:gamification:${userId}`)
      if (!raw) return
      const parsed = JSON.parse(raw) as GamificationProfile
      if (parsed && typeof parsed.xp === 'number') setData(parsed)
    } catch {
      // Caching is best-effort.
    }
  }, [userId])

  // Keep the cache warm with every refresh and heartbeat merge.
  useEffect(() => {
    if (!userId || !data) return
    try {
      localStorage.setItem(`movix:gamification:${userId}`, JSON.stringify(data))
    } catch {
      // Caching is best-effort.
    }
  }, [userId, data])

  // XP earned during a watch session arrives while this tab was hidden.
  useEffect(() => {
    if (!userId) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, refresh])

  // Live updates from this tab's heartbeats keep XP/level/streak numbers
  // moving during playback without a refetch; a slow poll covers other tabs.
  useEffect(() => {
    if (!userId) return
    const onBeat = (event: Event) => {
      const beat = (event as CustomEvent<HeartbeatResponse>).detail
      if (!beat || typeof beat.xp !== 'number') return
      setData((previous) => {
        if (!previous) return previous
        return {
          ...previous,
          xp: beat.xp ?? previous.xp,
          level: beat.level ?? previous.level,
          next_level_xp: beat.next_level_xp ?? previous.next_level_xp,
          current_streak: beat.current_streak ?? previous.current_streak,
          longest_streak: beat.longest_streak ?? previous.longest_streak,
          titles_completed: beat.titles_completed ?? previous.titles_completed,
          watched_today: beat.streak_incremented ? true : previous.watched_today,
        }
      })
      if (beat.achievements_unlocked?.length || beat.level_up || beat.title_completed) {
        void refresh(true)
      }
    }
    window.addEventListener(WATCH_XP_EVENT, onBeat)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true)
    }, 60_000)
    return () => {
      window.removeEventListener(WATCH_XP_EVENT, onBeat)
      window.clearInterval(timer)
    }
  }, [userId, refresh])

  return { data, loading, error, refresh }
}
