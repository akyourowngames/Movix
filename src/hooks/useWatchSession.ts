'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HEARTBEAT_CADENCE_MS,
  PRESENCE_HEARTBEAT_CADENCE_MS,
  WATCH_XP_EVENT,
  type HeartbeatResponse,
  type MediaKind,
  type Verification,
} from '@/lib/gamification'

export interface WatchSessionTarget {
  mediaType: MediaKind
  tmdbId: number
  season?: number | null
  episode?: number | null
  title?: string | null
  posterPath?: string | null
  server?: string | null
  verification: Verification
}

type Status = 'idle' | 'starting' | 'active' | 'ended' | 'error'

interface UseWatchSessionOptions {
  video: HTMLVideoElement | null
  target: WatchSessionTarget | null
  enabled: boolean
  onBeat?: (beat: HeartbeatResponse) => void
}

const RESTART_THROTTLE_MS = 60_000

/**
 * Starts a server-verified watch session on first play, heartbeats the current
 * position (never XP), and ends the session on pause/ended/pagehide/unmount.
 * Iframe targets use a reduced-rate presence session. The server decides all
 * credit; this hook never trusts or transmits elapsed time.
 */
export const useWatchSession = ({ video, target, enabled, onBeat }: UseWatchSessionOptions) => {
  const [status, setStatus] = useState<Status>('idle')
  const [lastBeat, setLastBeat] = useState<HeartbeatResponse | null>(null)

  const sessionIdRef = useRef<string | null>(null)
  const startingRef = useRef(false)
  const restartAtRef = useRef(0)
  const interactedRef = useRef(false)

  const optionsRef = useRef({ video, target, enabled, onBeat })
  optionsRef.current = { video, target, enabled, onBeat }

  const verification = target?.verification ?? null
  const targetKey = target
    ? `${target.verification}|${target.mediaType}|${target.tmdbId}|${target.season ?? ''}|${target.episode ?? ''}|${target.server ?? ''}`
    : null

  const start = useCallback(async () => {
    const current = optionsRef.current
    if (!current.enabled || !current.target || sessionIdRef.current || startingRef.current) {
      return
    }

    startingRef.current = true
    setStatus('starting')
    try {
      const response = await fetch('/api/gamification/session/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          media_type: current.target.mediaType,
          tmdb_id: current.target.tmdbId,
          season: current.target.season ?? null,
          episode: current.target.episode ?? null,
          title: current.target.title ?? null,
          poster_path: current.target.posterPath ?? null,
          server: current.target.server ?? null,
          verification: current.target.verification,
        }),
      })

      if (!response.ok) {
        setStatus('error')
        return
      }

      const data = await response.json()
      const id = data?.session?.id
      if (typeof id === 'string') {
        sessionIdRef.current = id
        setStatus('active')
      } else {
        setStatus('error')
      }
    } catch {
      setStatus('error')
    } finally {
      startingRef.current = false
    }
  }, [])

  const end = useCallback((reason: string) => {
    const id = sessionIdRef.current
    sessionIdRef.current = null
    setStatus((previous) => (previous === 'active' ? 'ended' : previous))
    if (!id) return

    const payload = JSON.stringify({ session_id: id, reason })

    if (reason === 'pagehide' || reason === 'unmount') {
      try {
        if (navigator.sendBeacon?.(
          '/api/gamification/session/end',
          new Blob([payload], { type: 'application/json' })
        )) {
          return
        }
      } catch {
        // fall through to fetch
      }
    }

    void fetch('/api/gamification/session/end', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => undefined)
  }, [])

  const restart = useCallback(() => {
    const now = Date.now()
    if (now - restartAtRef.current < RESTART_THROTTLE_MS) return
    restartAtRef.current = now
    void start()
  }, [start])

  const sendBeat = useCallback(async () => {
    const id = sessionIdRef.current
    const current = optionsRef.current
    if (!id || !current.target) return

    if (current.target.verification === 'hls') {
      const media = current.video
      if (!media || media.paused || media.ended || media.seeking) return
    } else if (document.visibilityState !== 'visible' || !interactedRef.current) {
      return
    }

    const position =
      current.target.verification === 'hls' && current.video
        ? Math.round(current.video.currentTime * 10) / 10
        : 0

    try {
      const response = await fetch('/api/gamification/session/heartbeat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session_id: id, position_seconds: position }),
        keepalive: true,
      })

      if (response.status === 404) {
        sessionIdRef.current = null
        setStatus('ended')
        restart()
        return
      }
      if (!response.ok) return

      const data: HeartbeatResponse = await response.json()
      setLastBeat(data)
      optionsRef.current.onBeat?.(data)
      window.dispatchEvent(new CustomEvent<HeartbeatResponse>(WATCH_XP_EVENT, { detail: data }))

      if (data.session_expired) {
        sessionIdRef.current = null
        setStatus('ended')
        restart()
      }
    } catch {
      // transient failure: the next tick retries
    }
  }, [restart])

  // Presence mode needs a real interaction before earning; a preloaded iframe
  // must not accrue on its own.
  useEffect(() => {
    if (!enabled) return
    const markInteracted = () => {
      interactedRef.current = true
    }
    window.addEventListener('pointerdown', markInteracted, { once: true, passive: true })
    window.addEventListener('keydown', markInteracted, { once: true })
    return () => {
      window.removeEventListener('pointerdown', markInteracted)
      window.removeEventListener('keydown', markInteracted)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled || !target) return
    const presence = verification === 'iframe_presence'
    if (!presence && !video) return

    const handlePlay = () => {
      void start()
    }
    const handlePause = () => end('pause')
    const handleEnded = () => end('ended')
    const handleSeeked = () => {
      void sendBeat()
    }
    const handleInteraction = () => {
      if (interactedRef.current) void start()
    }
    const handlePageHide = () => end('pagehide')

    if (presence) {
      window.addEventListener('pointerdown', handleInteraction)
      window.addEventListener('keydown', handleInteraction)
    } else if (video) {
      video.addEventListener('play', handlePlay)
      video.addEventListener('pause', handlePause)
      video.addEventListener('ended', handleEnded)
      video.addEventListener('seeked', handleSeeked)
    }

    const interval = window.setInterval(
      () => {
        void sendBeat()
      },
      presence ? PRESENCE_HEARTBEAT_CADENCE_MS : HEARTBEAT_CADENCE_MS
    )
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('pagehide', handlePageHide)
      if (presence) {
        window.removeEventListener('pointerdown', handleInteraction)
        window.removeEventListener('keydown', handleInteraction)
      } else if (video) {
        video.removeEventListener('play', handlePlay)
        video.removeEventListener('pause', handlePause)
        video.removeEventListener('ended', handleEnded)
        video.removeEventListener('seeked', handleSeeked)
      }
      end('unmount')
    }
    // targetKey/verification capture identity changes from memoized targets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, verification, targetKey, video, start, sendBeat, end])

  return { status, lastBeat }
}
