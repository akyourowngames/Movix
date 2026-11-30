'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type Hls from 'hls.js'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ExternalLink,
  ListFilter,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { hostLabel, languageLabel, playableChannelUrl } from '@/lib/sports/present'
import type { SportsChannel } from '@/lib/sports/types'
import { cn } from '@/lib/utils'

interface SportsPlayerProps {
  eventId: string
  title: string
  channels: SportsChannel[]
  fallbackUrl: string | null
}

type PlayerStatus = 'idle' | 'loading' | 'ready' | 'error'

function defaultChannelIndex(channels: SportsChannel[]) {
  const matchHindi = channels.findIndex(
    (channel) => channel.lang === 'hi' && !channel.name.startsWith('Server '),
  )
  if (matchHindi >= 0) return matchHindi
  const matchFeed = channels.findIndex((channel) => !channel.name.startsWith('Server '))
  if (matchFeed >= 0) return matchFeed
  const anyHindi = channels.findIndex((channel) => channel.lang === 'hi')
  return anyHindi >= 0 ? anyHindi : 0
}

function serverOf(name: string) {
  if (name.startsWith('Server 1 ·')) return 'server1'
  if (name.startsWith('Server 2 ·')) return 'server2'
  return 'match'
}

function isM3u8Url(url: string | null | undefined) {
  if (!url) return false
  try {
    return new URL(url, 'https://sports.invalid').pathname.toLowerCase().endsWith('.m3u8')
  } catch {
    return /\.m3u8(?:[?#]|$)/i.test(url)
  }
}

export default function SportsPlayer({
  eventId,
  title,
  channels,
  fallbackUrl,
}: SportsPlayerProps) {
  const uid = useId()
  const storageKey = `sports:channel:${eventId}`
  const [selected, setSelected] = useState(() => defaultChannelIndex(channels))
  const [status, setStatus] = useState<PlayerStatus>(() => {
    if (!channels.length) return 'idle'
    return isM3u8Url(channels[defaultChannelIndex(channels)]?.url) ? 'loading' : 'ready'
  })
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const [channelQuery, setChannelQuery] = useState('')
  const [serverFilter, setServerFilter] = useState('all')
  const [channelsOpen, setChannelsOpen] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const importToken = useRef(0)
  const restored = useRef(false)

  const channel = channels[selected] ?? channels[0] ?? null
  const url = playableChannelUrl(channel?.url)
  const isHls = isM3u8Url(url)
  const openUrl = url || playableChannelUrl(fallbackUrl)

  const serverOptions = useMemo(() => {
    const present = new Set(channels.map((option) => serverOf(option.name)))
    return [
      { id: 'all', label: `All feeds (${channels.length})`, visible: true },
      {
        id: 'match',
        label: `Match feeds (${channels.filter((c) => serverOf(c.name) === 'match').length})`,
        visible: present.has('match'),
      },
      {
        id: 'server1',
        label: `Server 1 (${channels.filter((c) => serverOf(c.name) === 'server1').length})`,
        visible: present.has('server1'),
      },
      {
        id: 'server2',
        label: `Server 2 (${channels.filter((c) => serverOf(c.name) === 'server2').length})`,
        visible: present.has('server2'),
      },
    ].filter((option) => option.visible)
  }, [channels])

  const visibleChannels = useMemo(() => {
    const query = channelQuery.trim().toLowerCase()
    return channels
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => {
        if (serverFilter !== 'all' && serverOf(option.name) !== serverFilter) return false
        if (!query) return true
        return `${option.name} ${option.quality} ${languageLabel(option.lang)}`
          .toLowerCase()
          .includes(query)
      })
  }, [channels, channelQuery, serverFilter])

  const destroyHls = useCallback(() => {
    importToken.current += 1
    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }
  }, [])

  useEffect(() => {
    if (restored.current) return
    restored.current = true
    try {
      const saved = window.sessionStorage.getItem(storageKey)
      if (!saved) return
      const index = channels.findIndex((candidate) => candidate.url === saved)
      if (index >= 0) setSelected(index)
    } catch {
      // Session memory is a convenience; playback still works without it.
    }
  }, [channels, storageKey])

  useEffect(() => {
    const video = videoRef.current
    if (!channel) {
      destroyHls()
      setStatus('idle')
      return
    }

    if (!isHls) {
      destroyHls()
      if (video) {
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
      setErrorMessage(null)
      setStatus('ready')
      return
    }

    if (!video) return

    setErrorMessage(null)

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      destroyHls()
      if (video.src !== url) {
        video.src = url as string
        video.load()
      }
      setStatus('loading')
      return
    }

    if (hlsRef.current) {
      setStatus('loading')
      hlsRef.current.loadSource(url as string)
      return
    }

    const token = ++importToken.current
    setStatus('loading')

    void import('hls.js')
      .then(({ default: HlsLibrary }) => {
        if (token !== importToken.current) return

        if (!HlsLibrary.isSupported()) {
          setStatus('error')
          setErrorMessage('HLS playback is not supported in this browser.')
          return
        }

        const hls = new HlsLibrary({ enableWorker: true })
        hlsRef.current = hls
        hls.loadSource(url as string)
        hls.attachMedia(video)

        hls.on(HlsLibrary.Events.MANIFEST_PARSED, () => setStatus('ready'))
        hls.on(HlsLibrary.Events.ERROR, (_event, data) => {
          if (!data.fatal) return
          setStatus('error')
          setErrorMessage('This stream could not be loaded. Try another channel or open the source.')
          hls.destroy()
          if (hlsRef.current === hls) hlsRef.current = null
        })
      })
      .catch(() => {
        if (token !== importToken.current) return
        setStatus('error')
        setErrorMessage('Could not load the HLS player.')
      })
  }, [channel, isHls, url, retryNonce, destroyHls])

  useEffect(() => {
    const video = videoRef.current
    return () => {
      destroyHls()
      if (video) {
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
    }
  }, [destroyHls])

  const selectChannel = (index: number) => {
    const next = channels[index]
    if (!next) return
    setSelected(index)
    try {
      window.sessionStorage.setItem(storageKey, next.url)
    } catch {
      // Playback does not depend on session storage.
    }
  }

  const retry = () => {
    destroyHls()
    const video = videoRef.current
    if (video) {
      video.removeAttribute('src')
      video.load()
    }
    setErrorMessage(null)
    setRetryNonce((value) => value + 1)
  }

  const showLoading = channels.length > 0 && isHls && status === 'loading'
  const showError = channels.length > 0 && isHls && status === 'error'

  return (
    <section aria-labelledby="sports-player-heading" className="surface-panel rounded-xl p-3 sm:p-4">
      <h2 id="sports-player-heading" className="sr-only">
        {title} player
      </h2>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Now playing</p>
          <p className="truncate text-sm font-semibold text-white">
            {channel?.name || 'No channel available'}
          </p>
          {url ? (
            <p className="truncate text-[11px] text-muted-foreground">{hostLabel(url)}</p>
          ) : null}
        </div>

        {openUrl ? (
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Open source
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex min-h-11 items-center rounded-full border border-white/10 px-4 py-2 text-sm font-semibold text-white/40"
          >
            Open source
          </span>
        )}
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-black">
        {channels.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-sm font-semibold text-white">No stream links yet</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              The source has not published a channel for this event. Use “Open source” to check
              the upstream page.
            </p>
          </div>
        ) : (
          <>
            {/* Both elements stay mounted; channel changes only swap the active source. */}
            <video
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              className={cn('h-full w-full', isHls ? 'block' : 'hidden')}
              aria-label={`${title} live player`}
              onLoadedMetadata={() => setStatus('ready')}
              onError={() => {
                if (!isHls) return
                setStatus('error')
                setErrorMessage(
                  'This stream could not be loaded. Try another channel or open the source.',
                )
              }}
            />

            <iframe
              ref={iframeRef}
              src={!isHls ? url ?? undefined : undefined}
              title={`${title} — ${channel?.name || 'channel'}`}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="origin-when-cross-origin"
              className={cn('h-full w-full border-0', isHls ? 'hidden' : 'block')}
            />
          </>
        )}

        {showLoading ? (
          <div
            role="status"
            aria-label="Loading stream"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/80"
          >
            <Loader2 className="h-8 w-8 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
            <span className="text-xs font-semibold text-white/75">Loading stream…</span>
          </div>
        ) : null}

        {showError ? (
          <div
            role="alert"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/90 p-6 text-center"
          >
            <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
            <p className="max-w-md text-sm font-semibold text-white">
              {errorMessage || 'This stream could not be loaded.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry
              </button>
              {openUrl ? (
                <a
                  href={openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open source
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
        If the embed shows “Prebuffering” or stays muted, click the video once. Some hosts require
        a gesture before playback.
      </p>

      <div className="mt-4">
        <button
          type="button"
          onClick={() => setChannelsOpen((open) => !open)}
          aria-expanded={channelsOpen}
          aria-controls={`${uid}-channels-panel`}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 px-3 text-left transition-colors hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <span className="flex min-w-0 items-center gap-2">
            <ListFilter className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="text-sm font-semibold text-white">Channels</span>
            <Badge variant="secondary" className="bg-white/10 text-white/75">
              {channels.length}
            </Badge>
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="hidden max-w-[220px] truncate text-xs text-muted-foreground sm:block">
              {channel?.name || 'Choose a feed'}
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-white/60 transition-transform',
                channelsOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </span>
        </button>

        <div
          id={`${uid}-channels-panel`}
          hidden={!channelsOpen}
          className="mt-2 rounded-xl border border-white/10 bg-black/20 p-3"
        >
          <fieldset>
            <legend className="sr-only">Channels</legend>
            <p className="text-xs text-muted-foreground">
              Your last channel is remembered for this event.
            </p>

        {channels.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-white/15 p-4 text-sm text-muted-foreground">
            No channel links are available for this event.
          </p>
        ) : (
          <>
            <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
              <div>
                <label htmlFor={`${uid}-channel-search`} className="sr-only">
                  Search channels
                </label>
                <input
                  id={`${uid}-channel-search`}
                  type="search"
                  value={channelQuery}
                  onChange={(event) => setChannelQuery(event.target.value)}
                  placeholder={`Search ${channels.length} channels…`}
                  className="min-h-11 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-sm text-white outline-none transition-colors placeholder:text-white/45 focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div>
                <label htmlFor={`${uid}-server-filter`} className="sr-only">
                  Server
                </label>
                <select
                  id={`${uid}-server-filter`}
                  value={serverFilter}
                  onChange={(event) => setServerFilter(event.target.value)}
                  className="min-h-11 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-sm text-white outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30"
                >
                  {serverOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Showing {visibleChannels.length} of {channels.length} channels.
            </p>

            {visibleChannels.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-white/15 p-4 text-sm text-muted-foreground">
                No channels match this search.
              </p>
            ) : (
              <div className="mt-3 grid max-h-[min(60vh,520px)] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {visibleChannels.map(({ option, index }) => {
                  const inputId = `${uid}-channel-${index}`
                  return (
                    <div key={option.url} className="min-w-0">
                  <input
                    type="radio"
                    id={inputId}
                    name={`${uid}-channels`}
                    value={option.url}
                    checked={selected === index}
                    onChange={() => selectChannel(index)}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={inputId}
                    className="flex min-h-11 cursor-pointer items-start justify-between gap-3 rounded-lg border border-white/10 bg-black/20 p-3 transition-colors hover:border-white/25 peer-checked:border-primary peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white">
                        {option.name}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        <Badge variant="outline" className="border-white/15 text-white/80">
                          {option.quality}
                        </Badge>
                        <Badge variant="secondary" className="bg-white/10 text-white/75">
                          {languageLabel(option.lang)}
                        </Badge>
                        <Badge
                          variant={option.ads ? 'destructive' : 'outline'}
                          className={option.ads ? undefined : 'border-white/15 text-white/65'}
                        >
                          {option.ads ? 'Ads' : 'Ad-free'}
                        </Badge>
                      </span>
                    </span>
                    {selected === index ? (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    ) : null}
                  </label>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
          </fieldset>
        </div>
      </div>
    </section>
  )
}
