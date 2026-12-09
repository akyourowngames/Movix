'use client'

import { useEffect, useRef, useState } from 'react'
import type Hls from 'hls.js'
import { AlertCircle, RefreshCw } from 'lucide-react'

interface HLSPlayerProps {
  src: string
  title?: string
  sourceType?: 'hls' | 'file'
  subtitleSrc?: string
  subtitleLabel?: string
  subtitleLang?: string
  onError?: () => void
  /** Exposes the underlying <video> so watch party sync can control it. */
  onVideoElement?: (element: HTMLVideoElement | null) => void
  /** Expand the whole watch-party stage, including its conversation panel. */
  fullscreenTarget?: { current: HTMLElement | null }
}

interface ArtplayerInstance {
  video: HTMLVideoElement
  on: (event: string, handler: (...args: unknown[]) => void) => void
  destroy: () => void
  setting: {
    add: (option: Record<string, unknown>) => void
    show: boolean
  }
  controls: {
    add: (option: Record<string, unknown>) => void
  }
  subtitle?: { show: boolean } | null
  hls?: Hls | null
}

type ArtplayerConstructor = new (options: Record<string, unknown>) => ArtplayerInstance

const ARTPLAYER_SRC = '/assets/vendor/artplayer.js'
let artplayerPromise: Promise<ArtplayerConstructor> | null = null

const loadArtplayer = () => {
  if (artplayerPromise) return artplayerPromise

  artplayerPromise = new Promise<ArtplayerConstructor>((resolve, reject) => {
    const existing = (window as unknown as { Artplayer?: ArtplayerConstructor }).Artplayer
    if (existing) {
      resolve(existing)
      return
    }

    const script = document.createElement('script')
    script.src = ARTPLAYER_SRC
    script.async = true
    script.onload = () => {
      const ctor = (window as unknown as { Artplayer?: ArtplayerConstructor }).Artplayer
      if (ctor) resolve(ctor)
      else reject(new Error('artplayer_missing'))
    }
    script.onerror = () => reject(new Error('artplayer_failed'))
    document.head.appendChild(script)
  }).catch((error) => {
    artplayerPromise = null
    throw error
  })

  return artplayerPromise
}

export default function HLSPlayer({
  src,
  title,
  sourceType = 'hls',
  subtitleSrc,
  subtitleLabel,
  onError,
  onVideoElement,
  fullscreenTarget,
}: HLSPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const onErrorRef = useRef(onError)
  const onVideoElementRef = useRef(onVideoElement)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    onVideoElementRef.current = onVideoElement
  }, [onVideoElement])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let cancelled = false
    let art: ArtplayerInstance | null = null
    setError(false)
    hlsRef.current?.destroy()
    hlsRef.current = null
    container.innerHTML = ''

    const fail = () => {
      if (cancelled) return
      setError(true)
      onErrorRef.current?.()
    }

    let currentArt: ArtplayerInstance | null = null
    let pendingLevels: { height?: number }[] | null = null
    let qualityAdded = false

    const applyQualitySetting = (
      levels: { height?: number }[],
      hls: Hls
    ) => {
      if (!currentArt || qualityAdded || levels.length === 0) return
      qualityAdded = true

      const seen = new Set<string>()
      const selector = [
        { html: 'Auto', level: -1, default: true },
        ...levels.flatMap((level, index) => {
          const label = level.height ? `${level.height}p` : `Level ${index + 1}`
          if (seen.has(label)) return []
          seen.add(label)
          return [{ html: label, level: index }]
        }),
      ]

      currentArt.setting.add({
        html: 'Quality',
        name: 'quality',
        selector,
        onSelect(item: { level: number; html: string }) {
          hls.currentLevel = item.level
          return item.html
        },
      })
    }

    const playM3u8 = (video: HTMLVideoElement, url: string) => {
      void import('hls.js')
        .then(({ default: HlsLibrary }) => {
          if (cancelled) return

          if (!HlsLibrary.isSupported()) {
            if (video.canPlayType('application/vnd.apple.mpegurl')) video.src = url
            else fail()
            return
          }

          const hls = new HlsLibrary({ enableWorker: true, lowLatencyMode: true })
          hlsRef.current = hls
          hls.loadSource(url)
          hls.attachMedia(video)

          hls.on(HlsLibrary.Events.MANIFEST_PARSED, (_event, data) => {
            if (data.levels.length === 0) return
            if (currentArt) applyQualitySetting(data.levels, hls)
            else pendingLevels = data.levels
          })

          hls.on(HlsLibrary.Events.ERROR, (_event, data) => {
            if (!data.fatal) return
            if (data.type === HlsLibrary.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad()
              return
            }
            if (data.type === HlsLibrary.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError()
              return
            }
            fail()
          })
        })
        .catch(fail)
    }

    void loadArtplayer()
      .then((Artplayer) => {
        if (cancelled || !containerRef.current) return

        art = new Artplayer({
          container,
          url: src,
          type: sourceType === 'file' ? 'mp4' : 'm3u8',
          title: title || '',
          theme: '#f0b232',
          lang: 'en',
          volume: 0.8,
          autoplay: false,
          autoSize: false,
          autoMini: true,
          autoPlayback: false,
          playbackRate: true,
          aspectRatio: true,
          setting: true,
          hotkey: true,
          pip: true,
          airplay: true,
          mini: true,
          mutex: true,
          backdrop: true,
          fullscreen: !fullscreenTarget,
          fullscreenWeb: !fullscreenTarget,
          screenshot: false,
          ...(subtitleSrc
            ? {
                subtitle: {
                  url: subtitleSrc,
                  type: 'vtt',
                  encoding: 'utf-8',
                  escape: false,
                  show: true,
                  style: {
                    color: '#ffffff',
                    'font-size': '28px',
                    'line-height': 1.4,
                    'text-shadow': '0 2px 5px rgba(0,0,0,0.85)',
                    'background-color': 'rgba(0,0,0,0.35)',
                    padding: '0.08em 0.32em',
                    'border-radius': '6px',
                  },
                },
              }
            : {}),
          customType: { m3u8: playM3u8 },
        })

        onVideoElementRef.current?.(art.video)
        currentArt = art
        if (pendingLevels && hlsRef.current) {
          applyQualitySetting(pendingLevels, hlsRef.current)
        }

        if (subtitleSrc && art.subtitle) {
          art.setting.add({
            html: 'Subtitles',
            name: 'subtitles',
            selector: [
              { html: 'On', value: 'on', default: true },
              { html: 'Off', value: 'off' },
            ],
            onSelect(item: { value: string; html: string }) {
              if (art?.subtitle) art.subtitle.show = item.value === 'on'
              return item.html
            },
          })
        }

        if (fullscreenTarget) {
          const button = document.createElement('button')
          button.type = 'button'
          button.setAttribute('aria-label', 'Fullscreen')
          button.innerHTML =
            '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>'
          button.addEventListener('click', () => {
            const target = fullscreenTarget.current
            if (!target) return
            if (document.fullscreenElement) {
              void document.exitFullscreen().catch(() => undefined)
            } else {
              void target.requestFullscreen().catch(() => undefined)
            }
          })
          art.controls.add({
            name: 'stage-fullscreen',
            position: 'right',
            html: button,
            tooltip: 'Fullscreen',
          })
        }

        art.on('video:error', fail)
      })
      .catch(fail)

    return () => {
      cancelled = true
      onVideoElementRef.current?.(null)
      hlsRef.current?.destroy()
      hlsRef.current = null
      currentArt = null
      if (art) {
        art.destroy()
        art = null
      }
    }
  }, [src, sourceType, subtitleSrc, fullscreenTarget, attempt])

  return (
    <div className="relative h-full w-full bg-black" aria-label={title ? `Video player: ${title}` : 'Video player'}>
      <div ref={containerRef} className={`h-full w-full ${error ? 'opacity-0' : ''}`} />

      {error ? (
        <div
          role="alert"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-950 p-8 text-center"
        >
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10">
            <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
          </div>
          <h3 className="mb-2 font-semibold text-white">Stream Error</h3>
          <p className="mb-6 max-w-sm text-sm text-muted-foreground">
            Failed to load the stream. This might be a temporary issue.
          </p>
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      <span className="sr-only">
        {subtitleSrc ? `${subtitleLabel || 'Subtitles'} available in the player settings.` : ''}
      </span>
    </div>
  )
}
