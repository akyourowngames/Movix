'use client'

import { forwardRef, useCallback, useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { buildEmbedProxyUrl, getHostConfig } from '@/lib/embed-hosts'

const DIRECT_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-downloads allow-presentation allow-pointer-lock allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation'
const FRAME_ALLOW = 'autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write'
const BLOCKED_KINDS = new Set(['window.open', 'anchor', 'middle-click', 'assign', 'form', 'nav'])
const DEBUG = process.env.NEXT_PUBLIC_DEBUG_EMBED === '1'

type Phase = 'idle' | 'probing' | 'proxy' | 'direct-sandbox' | 'direct-unsandboxed'

interface PlayerFrameProps {
  src: string
  host: string
  poster?: string
  title?: string
  allowFullScreen?: boolean
  className?: string
  fallbackSrc?: string
  fallbackHost?: string
  fallbackLabel?: string
  autoFallbackMs?: number
  onReady?: () => void
  onError?: () => void
}

const PlayerFrame = forwardRef<HTMLIFrameElement, PlayerFrameProps>(function PlayerFrame(
  { src, host, poster, title, allowFullScreen = true, className = '', fallbackSrc, fallbackHost, fallbackLabel, autoFallbackMs, onReady, onError },
  ref
) {
  const [armed, setArmed] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [loaded, setLoaded] = useState(false)
  const [usingFallback, setUsingFallback] = useState(false)
  const [blockedCount, setBlockedCount] = useState(0)
  const [blockedUrls, setBlockedUrls] = useState<string[]>([])
  const [toast, setToast] = useState('')
  const [frameScale, setFrameScale] = useState(1)
  const activeHost = usingFallback && fallbackHost ? fallbackHost : host
  const hostConfig = getHostConfig(activeHost)
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const insidePlayerRef = useRef(false)
  const fullscreenPendingRef = useRef(false)
  const probeRef = useRef<AbortController | null>(null)
  const sentRef = useRef(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setFrame = useCallback(
    (node: HTMLIFrameElement | null) => {
      frameRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  useEffect(() => {
    let origin = ''
    try {
      const parsed = new URL(src)
      if (parsed.protocol === 'https:') origin = parsed.origin
    } catch {
      return
    }
    if (!origin) return
    const existing = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[data-embed-warm]'))
    const made: HTMLLinkElement[] = []
    for (const rel of ['preconnect', 'dns-prefetch'] as const) {
      if (existing.some((link) => link.dataset.embedWarm === rel && link.href === `${origin}/`)) continue
      const link = document.createElement('link')
      link.rel = rel
      link.href = origin
      link.dataset.embedWarm = rel
      if (rel === 'preconnect') link.crossOrigin = 'anonymous'
      document.head.appendChild(link)
      made.push(link)
    }
    return () => {
      for (const link of made) link.remove()
    }
  }, [src])

  useEffect(() => {
    setArmed(false)
    setPhase('idle')
    setLoaded(false)
    setUsingFallback(false)
    setBlockedCount(0)
    setBlockedUrls([])
    sentRef.current = false
    probeRef.current?.abort()
    probeRef.current = null
    return () => probeRef.current?.abort()
  }, [src, host, fallbackSrc])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  // Mobile browsers hand embedded frames a viewport divided by the device pixel
  // ratio, so providers lay out at half size unless the frame is expanded and
  // visually scaled back down.
  useEffect(() => {
    const update = () => {
      const phone =
        window.matchMedia('(max-width: 767px)').matches &&
        (window.matchMedia('(pointer: coarse)').matches ||
          /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent))
      const dpr = window.devicePixelRatio || 1
      setFrameScale(phone && dpr > 1.01 ? dpr : 1)
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [])

  const sendTelemetry = useCallback(
    (kind: string) => {
      if (sentRef.current) return
      sentRef.current = true
      const storageKey = `movix_embed_blocked:${host}`
      try {
        if (window.sessionStorage.getItem(storageKey)) return
        window.sessionStorage.setItem(storageKey, '1')
      } catch {
        // Storage can be blocked; the in-memory guard still prevents repeats.
      }
      const body = JSON.stringify({
        event: 'embed_popup_blocked',
        path: `${window.location.pathname}${window.location.search}`,
        host,
        kind,
      })
      try {
        if (navigator.sendBeacon) {
          const sent = navigator.sendBeacon('/api/pulse', new Blob([body], { type: 'application/json' }))
          if (sent) return
        }
      } catch {
        // Fall through to fetch.
      }
      void fetch('/api/pulse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => undefined)
    },
    [host]
  )

  useEffect(() => {
    if (phase !== 'proxy') return
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return
      if (event.origin !== 'null' && event.origin !== window.location.origin) return
      const data = event.data as { t?: unknown; kind?: unknown; url?: unknown } | null
      if (!data || (data.t !== 'embed-blocked' && data.t !== 'embed-nav')) return
      const kind = data.t === 'embed-nav' ? 'nav' : typeof data.kind === 'string' && BLOCKED_KINDS.has(data.kind) ? data.kind : 'window.open'
      const url = typeof data.url === 'string' ? data.url.slice(0, 1024) : ''

      setBlockedCount((count) => count + 1)
      setBlockedUrls((urls) => [url || kind, ...urls].slice(0, 8))
      setToast('Ad tab blocked')
      if (toastTimer.current) clearTimeout(toastTimer.current)
      toastTimer.current = setTimeout(() => setToast(''), 2400)
      sendTelemetry(kind)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [phase, sendTelemetry])

  useEffect(() => {
    if (!armed || usingFallback || !fallbackSrc || !autoFallbackMs || phase !== 'direct-sandbox') return
    const frame = frameRef.current
    if (!frame) return
    let interacted = false
    const markInteracted = () => {
      interacted = true
    }
    frame.addEventListener('focus', markInteracted)
    window.addEventListener('blur', markInteracted)
    const timer = window.setTimeout(() => {
      if (interacted) return
      setUsingFallback(true)
      setPhase('direct-unsandboxed')
      setLoaded(false)
      setToast(`Switched to ${fallbackLabel || 'fallback'}`)
      if (toastTimer.current) clearTimeout(toastTimer.current)
      toastTimer.current = setTimeout(() => setToast(''), 2400)
    }, autoFallbackMs)
    return () => {
      window.clearTimeout(timer)
      frame.removeEventListener('focus', markInteracted)
      window.removeEventListener('blur', markInteracted)
    }
  }, [armed, autoFallbackMs, fallbackLabel, fallbackSrc, phase, usingFallback])

  useEffect(() => {
    if (!hostConfig.activationGuard || !armed || phase !== 'direct-unsandboxed') return
    const wrapper = containerRef.current
    const frame = frameRef.current
    if (!wrapper || !frame || !document.fullscreenEnabled) return

    const markInside = () => {
      insidePlayerRef.current = true
    }
    const markOutside = () => {
      insidePlayerRef.current = false
    }
    const syncFullscreen = () => {
      if (document.fullscreenElement === wrapper) insidePlayerRef.current = true
    }

    wrapper.addEventListener('pointerenter', markInside)
    wrapper.addEventListener('pointerleave', markOutside)
    wrapper.addEventListener('mouseenter', markInside)
    wrapper.addEventListener('mouseleave', markOutside)
    frame.addEventListener('focus', markInside)
    document.addEventListener('fullscreenchange', syncFullscreen)

    const timer = window.setInterval(() => {
      if (fullscreenPendingRef.current || !navigator.userActivation?.isActive) return
      if (!insidePlayerRef.current && document.activeElement !== frame) return
      fullscreenPendingRef.current = true
      wrapper
        .requestFullscreen({ navigationUI: 'hide' })
        .catch(() => undefined)
        .finally(() => {
          fullscreenPendingRef.current = false
        })
    }, 5)

    return () => {
      window.clearInterval(timer)
      wrapper.removeEventListener('pointerenter', markInside)
      wrapper.removeEventListener('pointerleave', markOutside)
      wrapper.removeEventListener('mouseenter', markInside)
      wrapper.removeEventListener('mouseleave', markOutside)
      frame.removeEventListener('focus', markInside)
      document.removeEventListener('fullscreenchange', syncFullscreen)
      insidePlayerRef.current = false
    }
  }, [armed, hostConfig.activationGuard, phase])

  const arm = async () => {
    if (armed) return
    setArmed(true)
    setLoaded(false)
    if (!hostConfig.proxy || hostConfig.frameSandbox !== 'direct') {
      setPhase(hostConfig.frameSandbox === 'direct' ? 'direct-sandbox' : 'direct-unsandboxed')
      return
    }
    setPhase('probing')
    probeRef.current?.abort()
    const controller = new AbortController()
    probeRef.current = controller
    const timeout = setTimeout(() => controller.abort(), 12_000)
    try {
      const response = await fetch(buildEmbedProxyUrl(src), {
        headers: { Accept: 'text/html' },
        signal: controller.signal,
      })
      const ok = response.ok && response.headers.get('x-embed-status') === 'ok'
      void response.body?.cancel().catch(() => undefined)
      if (controller.signal.aborted) return
      setPhase(ok ? 'proxy' : 'direct-unsandboxed')
    } catch {
      if (controller.signal.aborted && probeRef.current !== controller) return
      setPhase('direct-unsandboxed')
    } finally {
      clearTimeout(timeout)
    }
  }

  const activeSrc = usingFallback && fallbackSrc ? fallbackSrc : src
  const frameSrc = phase === 'proxy' ? buildEmbedProxyUrl(src) : activeSrc
  const showFrame = phase === 'proxy' || phase === 'direct-sandbox' || phase === 'direct-unsandboxed'
  const frameSandbox = phase === 'direct-sandbox' ? DIRECT_SANDBOX : undefined

  return (
    <div ref={containerRef} className={`relative h-full w-full overflow-hidden bg-black ${className}`}>
      {!armed && (
        <button
          type="button"
          onClick={arm}
          className="group absolute inset-0 z-10 flex items-center justify-center bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          aria-label={title ? `Play ${title}` : `Play from ${host}`}
        >
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element -- third-party poster URL
            <img
              src={poster}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-70 transition-opacity group-hover:opacity-80"
            />
          )}
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition-transform group-hover:scale-105">
            <Play className="ml-1 h-7 w-7" fill="currentColor" />
          </span>
        </button>
      )}

      {armed && (!loaded || phase === 'probing') && (
        <div role="status" aria-label="Loading video player" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-primary" />
        </div>
      )}

      {showFrame && (
        <iframe
          key={phase}
          ref={setFrame}
          src={frameSrc}
          title={title ? `Video player for ${title}` : `Video player from ${host}`}
          className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          allow={FRAME_ALLOW}
          allowFullScreen={allowFullScreen}
          referrerPolicy="origin"
          sandbox={frameSandbox}
          style={
            frameScale > 1
              ? ({
                  width: `${frameScale * 100}%`,
                  height: `${frameScale * 100}%`,
                  zoom: 1 / frameScale,
                } as React.CSSProperties)
              : undefined
          }
          onLoad={() => {
            setLoaded(true)
            onReady?.()
          }}
          onError={() => {
            if (phase === 'direct-sandbox' && fallbackSrc && !usingFallback) {
              setUsingFallback(true)
              setPhase('direct-unsandboxed')
              setLoaded(false)
              return
            }
            if (phase === 'proxy' || phase === 'direct-sandbox') {
              setLoaded(false)
              setPhase('direct-unsandboxed')
              return
            }
            onError?.()
          }}
        />
      )}

      <div role="status" aria-live="polite" className="pointer-events-none absolute right-3 top-3 z-20">
        {toast && (
          <span className="rounded-full border border-white/15 bg-black/85 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
            {toast}
          </span>
        )}
      </div>

      {DEBUG && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-20 max-w-[80%] rounded-md border border-white/15 bg-black/80 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-white/80">
          <div>{host} · {phase} · blocked {blockedCount}</div>
          {blockedUrls.map((url, index) => (
            <div key={`${index}-${url}`} className="truncate">{url}</div>
          ))}
        </div>
      )}
    </div>
  )
})

export default PlayerFrame
