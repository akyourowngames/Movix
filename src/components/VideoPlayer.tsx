'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { Check, ChevronDown, Maximize, Play, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { recordPlayback } from '@/lib/profileActions'
import { useAuth } from '@/components/AuthProvider'
import { useWatchSession, type WatchSessionTarget } from '@/hooks/useWatchSession'
import { XpToast } from '@/components/gamification/XpToast'
import {
  createEmbedWatchPartyPlayer,
  createMediaElementWatchPartyPlayer,
  registerWatchPartyPlayer,
} from '@/lib/watchPartyProtocol'
import { useLanguage } from '@/components/LanguageProvider'
import PlayerFrame from '@/components/PlayerFrame'

const HLSPlayer = dynamic(() => import('@/components/HLSPlayer'), {
  ssr: false,
  loading: () => (
    <div role="status" aria-label="Loading video player" className="flex h-full w-full items-center justify-center bg-black">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-primary" />
    </div>
  ),
})

interface StreamServer {
  id: string
  name: string
  note: string
  requiresImdb?: boolean
  animeOnly?: boolean
  kind?: 'iframe' | 'resolver'
  languages: ('hi' | 'en' | 'ja')[]
  movie: (tmdbId: string, imdbId?: string) => string
  tv: (tmdbId: string, season: number, episode: number, imdbId?: string, seasonName?: string) => string
}

const CINEZO_QUERY =
  'autoplay=false&poster=true&chromecast=true&servericon=true&setting=true&pip=true&font=Roboto&fontcolor=6f63ff&fontsize=20&opacity=0.5&primarycolor=e8b86d&secondarycolor=0a0a12&iconcolor=ffffff'

const cinezo = (path: string) => `https://player.cinezo.live/embed/${path}?${CINEZO_QUERY}`

const SERVERS: StreamServer[] = [
  {
    id: 'vidcore',
    name: 'VidSrc',
    kind: 'resolver',
    movie: (id: string, imdbId?: string) =>
      `/api/vidcore-vidsrc?type=movie&tmdbId=${encodeURIComponent(id)}&imdb=${encodeURIComponent(imdbId || '')}`,
    tv: (id: string, s: number, e: number, imdbId?: string) =>
      `/api/vidcore-vidsrc?type=tv&tmdbId=${encodeURIComponent(id)}&season=${s}&episode=${e}&imdb=${encodeURIComponent(imdbId || '')}`,
    note: 'VidSrc primary • VidCore fallback',
    languages: ['hi', 'en'],
  },
  {
    id: 'modiplay',
    name: 'ModiPlay',
    movie: (id: string) => `https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=${id}`,
    tv: (id: string, s: number, e: number) =>
      `https://rozgarlelo.modiplay.xyz/embed/tmdb/tv?id=${id}&s=${s}&e=${e}`,
    note: 'Hindi • Movies & web series',
    languages: ['hi'],
  },
  {
    id: 'autoembed',
    name: 'AutoEmbed',
    movie: (id: string) => `https://nxsha.space/embed/movie/${id}?lang=hindi&autoplay=true`,
    tv: (id: string, s: number, e: number) => `https://nxsha.space/embed/tv/${id}/${s}/${e}?lang=hindi&autoplay=true`,
    note: 'Hindi • Hollywood & Bollywood',
    languages: ['hi'],
  },
  {
    id: 'hindi-exclusive',
    name: 'Hindi Exclusive',
    kind: 'resolver',
    movie: (id: string, imdbId?: string) =>
      `/api/hindi-exclusive?type=movie&tmdbId=${id}&imdb=${encodeURIComponent(imdbId || '')}`,
    tv: (id: string, s: number, e: number, imdbId?: string) =>
      `/api/hindi-exclusive?type=tv&tmdbId=${id}&season=${s}&episode=${e}&imdb=${encodeURIComponent(imdbId || '')}`,
    note: 'Hindi • HDPlay4u → HDStream4U auto-failover',
    requiresImdb: true,
    languages: ['hi'],
  },
  {
    id: 'cinezo',
    name: 'Cinezo',
    movie: (id: string) => cinezo(`movie/${id}`),
    tv: (id: string, s: number, e: number) => cinezo(`tv/${id}/${s}/${e}`),
    note: 'English • Movies & web series',
    languages: ['en'],
  },
  {
    id: 'cinesrc',
    name: 'CineSrc',
    movie: (id: string) => `https://cinesrc.st/embed/movie/${id}`,
    tv: (id: string, s: number, e: number) => `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}`,
    note: 'English only',
    languages: ['en'],
  },
  {
    id: 'reanime',
    name: 'Re:ANIME',
    kind: 'resolver',
    animeOnly: true,
    movie: (id: string) =>
      `/api/reanime?type=movie&tmdbId=${encodeURIComponent(id)}&season=1&episode=1`,
    tv: (id: string, s: number, e: number) =>
      `/api/reanime?type=tv&tmdbId=${encodeURIComponent(id)}&season=${s}&episode=${e}`,
    note: 'Anime only • Sub & dub • FlixCloud player',
    languages: ['ja', 'en'],
  },
  {
    id: 'anime-hindi',
    name: 'Anime Hindi',
    kind: 'resolver',
    animeOnly: true,
    movie: (id: string) =>
      `/api/anime-hindi?type=movie&tmdbId=${encodeURIComponent(id)}&season=1&episode=1`,
    tv: (id: string, s: number, e: number) =>
      `/api/anime-hindi?type=tv&tmdbId=${encodeURIComponent(id)}&season=${s}&episode=${e}`,
    note: 'Anime only • Hindi dub • Auto-failover: Hindidub → HDAnime',
    languages: ['hi'],
  },
]

const AUTO_EMBED_INDEX = SERVERS.findIndex((server) => server.name === 'AutoEmbed')

const languageLabel = (lang: 'hi' | 'en' | 'ja') => lang === 'hi' ? 'HI' : lang === 'ja' ? 'JP' : 'EN'
const languageName = (lang: 'hi' | 'en' | 'ja') => lang === 'hi' ? 'Hindi' : lang === 'ja' ? 'Japanese' : 'English'
const languageChip = (lang: 'hi' | 'en' | 'ja') =>
  lang === 'hi'
    ? 'bg-orange-400/15 text-orange-300'
    : lang === 'ja'
      ? 'bg-fuchsia-400/15 text-fuchsia-300'
      : 'bg-sky-400/15 text-sky-300'

const chipClass = (active: boolean) =>
  `inline-flex min-h-9 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
    active
      ? 'border-primary/70 bg-primary/15 text-primary'
      : 'border-white/15 text-muted-foreground hover:border-white/30 hover:text-white'
  }`

interface VideoPlayerProps {
  tmdbId: string
  imdbId?: string
  type?: 'movie' | 'tv'
  season?: number
  episode?: number
  title?: string
  isAnime?: boolean
  seasonName?: string
  initialServerId?: string
  /** Next episode number, when the show has one after the current episode. */
  nextEpisode?: number
  /** Navigates to and starts the next episode. */
  onPlayNext?: () => void
  /** When set, exposes a player adapter under this room id for watch party sync. */
  watchPartyPlayerId?: string
  /** Makes the player's fullscreen control expand the room stage and chat. */
  watchPartyFullscreenTarget?: { current: HTMLElement | null }
}

interface PlayerPrefs {
  lang: 'sub' | 'dub'
  autoNext: boolean
  skipIntro: boolean
  skipOutro: boolean
}

const PLAYER_PREFS_KEY = 'movix_player_prefs'
const DEFAULT_PLAYER_PREFS: PlayerPrefs = {
  lang: 'sub',
  autoNext: true,
  skipIntro: true,
  skipOutro: true,
}

export default function VideoPlayer({
  tmdbId,
  imdbId,
  type = 'movie',
  season = 1,
  episode = 1,
  title,
  isAnime = false,
  seasonName,
  initialServerId,
  nextEpisode,
  onPlayNext,
  watchPartyPlayerId,
  watchPartyFullscreenTarget,
}: VideoPlayerProps) {
  const isServerAvailable = (server: StreamServer) =>
    (!server.animeOnly || isAnime) && (!server.requiresImdb || Boolean(imdbId))
  const initialServerIndex = (() => {
    const preferred = initialServerId
      ? SERVERS.findIndex((server) => server.id === initialServerId && isServerAvailable(server))
      : -1
    return preferred >= 0 ? preferred : SERVERS.findIndex(isServerAvailable)
  })()
  const hasPreferredServer = Boolean(
    initialServerId && SERVERS.some((server) => server.id === initialServerId && isServerAvailable(server)),
  )
  const [serverIndex, setServerIndex] = useState(initialServerIndex >= 0 ? initialServerIndex : 0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [iframeKey, setIframeKey] = useState(0)
  const [isPhone, setIsPhone] = useState(false)
  const [mobileFrameScale, setMobileFrameScale] = useState(1)
  const [frameIdentity, setFrameIdentity] = useState(`${tmdbId}:${type}:${season}:${episode}`)
  const [resolved, setResolved] = useState<{
    src: string
    mode: 'hls' | 'file' | 'iframe'
    subtitleSrc?: string
    provider?: string
  } | null>(null)
  const [sourceOptions, setSourceOptions] = useState<
    Array<{ id: string; label: string; url: string }>
  >([])
  const [sourcePreference, setSourcePreference] = useState<string>('auto')
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null)
  const [prefs, setPrefs] = useState<PlayerPrefs>(DEFAULT_PLAYER_PREFS)
  const [upNext, setUpNext] = useState(false)
  const [countdown, setCountdown] = useState(10)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const endedHandled = useRef(false)
  const mobileDefaultApplied = useRef(false)
  const { language } = useLanguage()
  const { user } = useAuth()

  const currentServer = SERVERS[serverIndex]
  const isResolver = currentServer.kind === 'resolver'
  const isReanime = currentServer.id === 'reanime'
  const isHindiExclusive = currentServer.id === 'hindi-exclusive'
  const isVidcorePair = currentServer.id === 'vidcore'
  const usesFallbackSources = isHindiExclusive || isVidcorePair
  const sourceChoices = sourceOptions.length > 0
    ? sourceOptions.map((source) => ({ id: source.id, label: source.label }))
    : isVidcorePair
      ? [
          { id: 'vidcore', label: 'VidCore' },
          { id: 'vidsrc', label: 'VidSrc' },
        ]
      : isHindiExclusive
        ? [
            { id: 'hdplay4u', label: 'HDPlay4u' },
            { id: 'hdstream4u', label: 'HDStream4U' },
          ]
        : []

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PLAYER_PREFS_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<PlayerPrefs>
      setPrefs((prev) => ({
        lang: parsed.lang === 'dub' || parsed.lang === 'sub' ? parsed.lang : prev.lang,
        autoNext: typeof parsed.autoNext === 'boolean' ? parsed.autoNext : prev.autoNext,
        skipIntro: typeof parsed.skipIntro === 'boolean' ? parsed.skipIntro : prev.skipIntro,
        skipOutro: typeof parsed.skipOutro === 'boolean' ? parsed.skipOutro : prev.skipOutro,
      }))
    } catch {
      // Storage can be blocked; defaults are fine.
    }
  }, [])

  const updatePrefs = (patch: Partial<PlayerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(PLAYER_PREFS_KEY, JSON.stringify(next))
      } catch {
        // Persisting preferences is best-effort.
      }
      return next
    })
  }

  useEffect(() => {
    endedHandled.current = false
    setUpNext(false)
    setCountdown(10)
  }, [tmdbId, type, season, episode, serverIndex, prefs.lang, iframeKey])

  // Prefer AutoEmbed on phones unless the user already chose a server.
  useEffect(() => {
    const compute = () => {
      const narrow = window.matchMedia('(max-width: 767px)').matches
      const coarse = window.matchMedia('(pointer: coarse)').matches
      const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      setIsPhone(narrow && (coarse || mobileUa))
    }
    compute()
    window.addEventListener('resize', compute)
    return () => window.removeEventListener('resize', compute)
  }, [])

  useEffect(() => {
    if (!isPhone) {
      setMobileFrameScale(1)
      return
    }
    const dpr = window.devicePixelRatio || 1
    if (dpr <= 1.01) {
      setMobileFrameScale(1)
      return
    }
    let cancelled = false
    let settled = false
    const probe = document.createElement('iframe')
    probe.setAttribute('sandbox', 'allow-scripts')
    probe.setAttribute('aria-hidden', 'true')
    probe.tabIndex = -1
    probe.style.cssText =
      'position:fixed;left:-9999px;top:0;width:120px;height:40px;border:0;opacity:0;pointer-events:none'
    probe.src =
      "data:text/html,<script>parent.postMessage({type:'movix-frame-probe',innerWidth:innerWidth},'*')</script>"
    const finish = (compensate: boolean) => {
      if (settled) return
      settled = true
      window.removeEventListener('message', onMessage)
      probe.remove()
      if (!cancelled) setMobileFrameScale(compensate ? dpr : 1)
    }
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; innerWidth?: unknown } | null
      if (!data || data.type !== 'movix-frame-probe' || typeof data.innerWidth !== 'number') return
      finish(data.innerWidth < 96)
    }
    window.addEventListener('message', onMessage)
    document.body.appendChild(probe)
    const timer = window.setTimeout(() => finish(true), 1500)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      probe.remove()
    }
  }, [isPhone])

  useEffect(() => {
    if (mobileDefaultApplied.current) return
    mobileDefaultApplied.current = true
    const mobile = window.matchMedia('(max-width: 767px)').matches
    if (!mobile || hasPreferredServer) return
    if (AUTO_EMBED_INDEX > 0) {
      setServerIndex(AUTO_EMBED_INDEX)
      setIframeKey((key) => key + 1)
    }
  }, [hasPreferredServer])

  const currentFrameIdentity = `${tmdbId}:${type}:${season}:${episode}`

  useEffect(() => {
    if (frameIdentity === currentFrameIdentity) return
    setFrameIdentity(currentFrameIdentity)
    setLoading(true)
    setError(false)
  }, [currentFrameIdentity, frameIdentity])

  useEffect(() => {
    if (!isResolver) {
      setResolved(null)
      return
    }

    const controller = new AbortController()
    let cancelled = false
    const baseUrl =
      type === 'tv'
        ? currentServer.tv(tmdbId, season, episode, imdbId, seasonName)
        : currentServer.movie(tmdbId, imdbId)
    const resolverUrl = isReanime
      ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}lang=${prefs.lang}`
      : usesFallbackSources
        ? `${baseUrl}&source=${sourcePreference}`
        : baseUrl

    setResolved(null)
    setLoading(true)
    setError(false)
    if (usesFallbackSources) setSourceOptions([])

    fetch(resolverUrl, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        let payload: {
          url?: unknown
          mode?: unknown
          subtitleSrc?: unknown
          provider?: unknown
          sources?: unknown
        } | null = null
        try {
          payload = await response.json()
        } catch {
          payload = null
        }
        if (cancelled) return
        if (usesFallbackSources && Array.isArray(payload?.sources)) {
          setSourceOptions(
            (payload.sources as Array<{ id?: unknown; label?: unknown; url?: unknown }>)
              .filter(
                (source) =>
                  source &&
                  typeof source.id === 'string' &&
                  typeof source.label === 'string' &&
                  typeof source.url === 'string'
              )
              .map((source) => ({
                id: String(source.id),
                label: String(source.label),
                url: String(source.url),
              }))
          )
        }
        if (!response.ok) throw new Error('Stream resolver failed')
        if (!payload?.url) throw new Error('No stream returned')
        const mode = payload.mode === 'hls' || payload.mode === 'file' ? payload.mode : 'iframe'
        setResolved({
          src: String(payload.url),
          mode,
          subtitleSrc: payload.subtitleSrc ? String(payload.subtitleSrc) : undefined,
          provider: typeof payload.provider === 'string' ? payload.provider : undefined,
        })
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return
        setLoading(false)
        setError(true)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [isResolver, currentServer, serverIndex, tmdbId, imdbId, type, season, episode, seasonName, iframeKey, prefs.lang, isReanime, usesFallbackSources, sourcePreference])

  useEffect(() => {
    recordPlayback({
      id: Number(tmdbId),
      type,
      season: type === 'tv' ? season : null,
      episode: type === 'tv' ? episode : null,
      title: title ?? null,
      serverId: currentServer.id,
      serverName: currentServer.name,
    })
  }, [tmdbId, type, season, episode, title, currentServer.id, currentServer.name])

  const isAvailable = isServerAvailable

  const getEmbedUrl = () => {
    if (type === 'tv') {
      return currentServer.tv(tmdbId, season, episode, imdbId, seasonName)
    }
    return currentServer.movie(tmdbId, imdbId)
  }

  const iframeSrc = isResolver
    ? resolved?.mode === 'iframe'
      ? resolved.src
      : null
    : getEmbedUrl()
  const iframeHost = (() => {
    if (!iframeSrc) return ''
    try {
      return new URL(iframeSrc).hostname
    } catch {
      return ''
    }
  })()
  const vidcoreFallbackSrc =
    isVidcorePair && resolved?.provider === 'vidcore'
      ? sourceOptions.find((source) => source.id === 'vidsrc')?.url
      : undefined
  const streamSrc = isResolver && resolved && resolved.mode !== 'iframe' ? resolved.src : null
  const streamMode = resolved?.mode === 'file' ? 'file' : 'hls'
  const externalUrl = isResolver ? resolved?.src || '' : getEmbedUrl()

  const postReanimePrefs = useCallback(() => {
    if (!isReanime) return
    iframeRef.current?.contentWindow?.postMessage(
      {
        command: 'updatePreferences',
        value: { skipIntro: prefs.skipIntro, skipOutro: prefs.skipOutro, autoPlay: false },
      },
      '*'
    )
  }, [isReanime, prefs.skipIntro, prefs.skipOutro])

  useEffect(() => {
    postReanimePrefs()
    const timer = setTimeout(postReanimePrefs, 1500)
    return () => clearTimeout(timer)
  }, [postReanimePrefs, iframeSrc, iframeKey])

  const showUpNext = useCallback(() => {
    if (endedHandled.current || nextEpisode == null || !onPlayNext) return
    endedHandled.current = true
    setUpNext(true)
    setCountdown(10)
  }, [nextEpisode, onPlayNext])

  useEffect(() => {
    if (!videoElement) return
    const handleEnded = () => showUpNext()
    videoElement.addEventListener('ended', handleEnded)
    return () => videoElement.removeEventListener('ended', handleEnded)
  }, [videoElement, showUpNext])

  useEffect(() => {
    if (!isReanime || resolved?.mode !== 'iframe') return
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      if (typeof event.data?.playerStatus === 'string') postReanimePrefs()
      if (event.data?.playerStatus === 'Ended') showUpNext()
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [isReanime, resolved, showUpNext, postReanimePrefs])

  useEffect(() => {
    if (!upNext || !prefs.autoNext) return
    if (countdown <= 0) {
      setUpNext(false)
      onPlayNext?.()
      return
    }
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [upNext, prefs.autoNext, countdown, onPlayNext])

  const watchTarget = useMemo<WatchSessionTarget | null>(() => {
    const numericId = Number(tmdbId)
    if (!Number.isFinite(numericId) || numericId <= 0) return null
    const shared = {
      mediaType: type,
      tmdbId: numericId,
      season: type === 'tv' ? season : null,
      episode: type === 'tv' ? episode : null,
      title: title ?? null,
      server: currentServer.id,
    }
    if (streamSrc) return { ...shared, verification: 'hls' }
    if (iframeSrc) return { ...shared, verification: 'iframe_presence' }
    return null
  }, [streamSrc, iframeSrc, type, tmdbId, season, episode, title, currentServer.id])

  const { lastBeat } = useWatchSession({
    video: videoElement,
    target: watchTarget,
    enabled: Boolean(user) && !watchPartyPlayerId,
  })

  // Expose a player adapter for watch party sync. HLS/file streams are fully
  // seekable; third-party iframes are honestly reported as 'embed'.
  useEffect(() => {
    if (!watchPartyPlayerId) return
    if (streamSrc) {
      if (!videoElement) return
      return registerWatchPartyPlayer(
        watchPartyPlayerId,
        createMediaElementWatchPartyPlayer(videoElement)
      )
    }
    return registerWatchPartyPlayer(watchPartyPlayerId, createEmbedWatchPartyPlayer())
  }, [watchPartyPlayerId, streamSrc, videoElement])

  const handleServerChange = (index: number) => {
    if (index === serverIndex) return
    setServerIndex(index)
    setResolved(null)
    setLoading(true)
    setError(false)
    setSourcePreference('auto')
    setSourceOptions([])
    setIframeKey(prev => prev + 1)
  }

  const handleRetry = () => {
    setResolved(null)
    setLoading(true)
    setError(false)
    setIframeKey(prev => prev + 1)
  }

  const handleNextServer = () => {
    for (let step = 1; step <= SERVERS.length; step++) {
      const next = (serverIndex + step) % SERVERS.length
      if (isAvailable(SERVERS[next])) {
        handleServerChange(next)
        return
      }
    }
  }

  return (
    <div className="watch-party-video-player w-full space-y-4">
      {/* Server Switcher */}
      <section
        aria-labelledby="stream-server-heading"
        className="watch-party-server-picker rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:p-4"
      >
        <div className="mb-3 flex flex-col gap-1 sm:mb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <div>
            <h2 id="stream-server-heading" className="text-sm font-semibold text-white sm:text-base">
              Choose a server
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Switch anytime if playback does not start.
            </p>
          </div>
          <p className="hidden text-xs text-muted-foreground sm:block">
            {SERVERS.filter(isAvailable).length} options available
          </p>
        </div>

        <div className="md:hidden">
          <label htmlFor="mobile-stream-server" className="sr-only">
            Choose a playback server
          </label>
          <div className="relative">
            <select
              id="mobile-stream-server"
              value={currentServer.id}
              onChange={(event) => {
                const index = SERVERS.findIndex((server) => server.id === event.target.value)
                if (index >= 0) handleServerChange(index)
              }}
              className="min-h-12 w-full appearance-none rounded-lg border border-white/15 bg-zinc-900 px-3 pr-11 text-sm font-medium text-white outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30"
            >
              {SERVERS.map((server) =>
                isAvailable(server) ? (
                  <option key={server.id} value={server.id}>
                    {server.name} — {server.languages.map(languageName).join(' + ')}
                  </option>
                ) : null
              )}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        <div
          role="group"
          aria-label="Available playback servers"
          className="hidden grid-cols-2 gap-2 md:grid md:grid-cols-3 md:gap-3 lg:grid-cols-6"
        >
          {SERVERS.map((s, i) => {
            if (!isAvailable(s)) return null
            const selected = serverIndex === i

            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={selected}
                aria-label={`${s.name}. ${s.note}${selected ? '. Selected' : ''}`}
                onClick={() => handleServerChange(i)}
                className={`flex min-h-[82px] w-full min-w-0 flex-col items-start justify-center rounded-lg border px-3 py-2.5 text-left transition-[color,background-color,border-color,transform] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:min-h-[90px] sm:px-3.5 ${
                  selected
                    ? 'border-primary/80 bg-primary/[0.12] shadow-[inset_0_0_0_1px_hsla(var(--primary)/0.2)]'
                    : 'border-white/10 bg-black/20 hover:border-white/25 hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex w-full min-w-0 items-center justify-between gap-2">
                  <span className={`truncate text-sm font-semibold ${selected ? 'text-primary' : 'text-white'}`}>
                    {s.name}
                  </span>
                  {selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />}
                </span>
                <span className="mt-1 w-full truncate text-[11px] leading-4 text-muted-foreground sm:text-xs">
                  {s.note}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-1">
                  {s.languages.map((lang) => (
                    <span
                      key={lang}
                      title={`${languageName(lang)} audio`}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold leading-none ${languageChip(lang)}`}
                    >
                      {languageLabel(lang)}
                    </span>
                  ))}
                  {selected && (
                    <span className="ml-auto text-[9px] font-semibold uppercase tracking-wide text-primary">
                      Selected
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Playback
          </span>
          {usesFallbackSources && (sourceOptions.length > 0 || error) && (
            <label className="inline-flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Source
              </span>
              <select
                value={sourcePreference}
                aria-label={`${currentServer.name} source`}
                onChange={(event) => {
                  setSourcePreference(event.target.value)
                  handleRetry()
                }}
                className="min-h-9 rounded-full border border-white/15 bg-zinc-900 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="auto">Auto (failover)</option>
                {sourceChoices.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {isReanime && (
            <div
              role="group"
              aria-label="Audio language"
              className="inline-flex overflow-hidden rounded-full border border-white/15"
            >
              {(['sub', 'dub'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={prefs.lang === value}
                  aria-label={value === 'sub' ? 'Japanese audio with subtitles' : 'English dub'}
                  onClick={() => updatePrefs({ lang: value })}
                  className={`min-h-9 px-3 text-[11px] font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    prefs.lang === value
                      ? 'bg-primary text-black'
                      : 'text-muted-foreground hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            aria-pressed={prefs.autoNext}
            onClick={() => updatePrefs({ autoNext: !prefs.autoNext })}
            className={chipClass(prefs.autoNext)}
          >
            Auto next
          </button>
          {isReanime && (
            <>
              <button
                type="button"
                aria-pressed={prefs.skipIntro}
                onClick={() => updatePrefs({ skipIntro: !prefs.skipIntro })}
                className={chipClass(prefs.skipIntro)}
              >
                Skip intro
              </button>
              <button
                type="button"
                aria-pressed={prefs.skipOutro}
                onClick={() => updatePrefs({ skipOutro: !prefs.skipOutro })}
                className={chipClass(prefs.skipOutro)}
              >
                Skip outro
              </button>
            </>
          )}
          {nextEpisode != null && onPlayNext && (
            <button
              type="button"
              onClick={onPlayNext}
              className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              Next ep
            </button>
          )}
        </div>
      </section>

      {/* Player */}
      <div className="watch-party-video-frame relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl">
        <XpToast beat={lastBeat} />
        {/* Loading State */}
        {loading && !error && !iframeSrc && (
          <div role="status" aria-live="polite" className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 z-20">
            <div className="relative mb-6">
              <div className="animate-spin rounded-full h-14 w-14 border-2 border-white/10 border-t-primary" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
              </div>
            </div>
            <p className="mb-1 text-sm text-muted-foreground">
              Loading {currentServer.name}...
            </p>
            {title && <p className="text-xs text-muted-foreground">{title}</p>}
          </div>
        )}

        {/* Error State */}
        {error && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 z-20 p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-4">
              <WifiOff className="w-8 h-8 text-red-400" />
            </div>
            <h3 className="text-white font-semibold mb-2">{currentServer.name} unavailable</h3>
            <p className="mb-6 max-w-sm text-sm text-muted-foreground">
              Try another server — content may not be indexed here.
            </p>
            {usesFallbackSources && sourceChoices.length > 0 && (
              <div className="mb-6 w-full max-w-sm">
                <p className="mb-2 text-xs text-muted-foreground">
                  Auto mode tried the primary host first — pick one to force a retry:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {sourceChoices.map((source) => (
                    <button
                      key={source.id}
                      type="button"
                      aria-pressed={sourcePreference === source.id}
                      onClick={() => {
                        setSourcePreference(source.id)
                        handleRetry()
                      }}
                      className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        sourcePreference === source.id
                          ? 'border-primary bg-primary text-black'
                          : 'border-white/20 text-white hover:bg-white/10'
                      }`}
                    >
                      {source.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleRetry}
                className="flex min-h-11 min-w-[44px] items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm transition-[color,background-color,transform] hover:bg-white/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </button>
              <button
                type="button"
                onClick={handleNextServer}
                className="flex min-h-11 min-w-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-black transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Wifi className="w-4 h-4" />
                Try Next Server
              </button>
              {externalUrl && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-center rounded-lg border border-white/20 px-4 py-2 text-sm transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Open in new tab
                </a>
              )}
            </div>
          </div>
        )}

        {streamSrc ? (
          <HLSPlayer
            key={`hls-${serverIndex}-${iframeKey}-${frameIdentity}`}
            src={streamSrc}
            title={title}
            sourceType={streamMode}
            subtitleSrc={resolved?.subtitleSrc}
            subtitleLabel="Subtitles"
            subtitleLang={language}
            onVideoElement={setVideoElement}
            fullscreenTarget={watchPartyFullscreenTarget}
            onError={() => {
              setLoading(false)
              setError(true)
            }}
          />
        ) : iframeSrc ? (
          isPhone ? (
            <iframe
              key={`player-${serverIndex}-${iframeKey}-${frameIdentity}`}
              ref={iframeRef}
              src={iframeSrc}
              title={title ? `Video player for ${title}` : `Video player from ${currentServer.name}`}
              className={`h-full w-full transition-opacity duration-500 ${
                loading || error ? 'opacity-0' : 'opacity-100'
              }`}
              allowFullScreen={!watchPartyPlayerId}
              allow={
                watchPartyPlayerId
                  ? 'autoplay; encrypted-media; picture-in-picture'
                  : 'autoplay; encrypted-media; picture-in-picture; fullscreen'
              }
              referrerPolicy="origin"
              style={
                mobileFrameScale > 1
                  ? {
                      width: `${mobileFrameScale * 100}%`,
                      height: `${mobileFrameScale * 100}%`,
                    }
                  : undefined
              }
              onLoad={() => {
                postReanimePrefs()
                setLoading(false)
                setError(false)
              }}
              onError={() => {
                setLoading(false)
                setError(true)
              }}
            />
          ) : (
            <PlayerFrame
              key={`player-${serverIndex}-${iframeKey}-${frameIdentity}`}
              ref={iframeRef}
              src={iframeSrc}
              host={iframeHost}
              title={title}
              allowFullScreen={!watchPartyPlayerId}
              fallbackSrc={vidcoreFallbackSrc}
              fallbackHost="vidsrc.sh"
              fallbackLabel="VidSrc"
              autoFallbackMs={12_000}
              onReady={() => {
                postReanimePrefs()
                setLoading(false)
                setError(false)
              }}
              onError={() => {
                setLoading(false)
                setError(true)
              }}
            />
          )
        ) : null}
        {upNext && nextEpisode != null && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Up next: episode ${nextEpisode}`}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4"
          >
            <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900 p-6 text-center shadow-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Up next
              </p>
              <p className="mt-1 text-xl font-semibold text-white">Episode {nextEpisode}</p>
              {prefs.autoNext && (
                <p className="mt-1 text-sm text-muted-foreground">
                  Playing in {Math.max(countdown, 0)}s
                </p>
              )}
              <div className="mt-5 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUpNext(false)
                    onPlayNext?.()
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-black transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Play now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUpNext(false)
                    setCountdown(10)
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg border border-white/15 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
        {watchPartyPlayerId && watchPartyFullscreenTarget && (
          <button
            type="button"
            aria-label="Watch fullscreen with room chat"
            title="Watch fullscreen with room chat"
            onClick={() => {
              const target = watchPartyFullscreenTarget.current
              if (!target) return
              if (document.fullscreenElement === target) {
                void document.exitFullscreen().catch(() => undefined)
              } else {
                void target.requestFullscreen().catch(() => undefined)
              }
            }}
            className="watch-party-enter-fullscreen absolute right-3 top-3 z-30 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/70 text-white shadow-lg backdrop-blur-sm transition hover:bg-black/90 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Maximize className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
