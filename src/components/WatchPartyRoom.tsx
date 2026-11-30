'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  Clock3,
  Heart,
  Link2,
  Loader2,
  Maximize,
  MessageCircle,
  Minimize,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Send,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Square,
  Users,
  WandSparkles,
  WifiOff,
} from 'lucide-react'
import VideoPlayer from '@/components/VideoPlayer'
import { useAuth } from '@/components/AuthProvider'
import { useWatchParty } from '@/lib/watchPartyClient'
import { emitWatchPartyAction } from '@/lib/watchPartyProtocol'
import {
  formatWatchPartyPosition,
  WATCH_PARTY_LIMITS,
  WATCH_PARTY_REACTIONS,
} from '@/lib/watchParty'

type RoomTab = 'chat' | 'comments'

interface WatchPartyRoomProps {
  roomId: string
  inviteToken: string | null
  movieId?: string
  title: string
  backdropPath?: string
  mediaType: 'movie' | 'tv'
  season?: number
  episode?: number
}

const AVATAR_COLORS = [
  'from-fuchsia-400 to-violet-500',
  'from-sky-400 to-blue-600',
  'from-emerald-400 to-teal-600',
  'from-amber-300 to-orange-500',
  'from-rose-400 to-pink-600',
  'from-cyan-400 to-teal-500',
]

const colorFor = (id: string) => {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

const initialsFor = (name: string) => (name.trim()[0] || '?').toUpperCase()

const timeFor = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

const formatPosition = (seconds: number) => formatWatchPartyPosition(seconds)
const prefersChatOverlay = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

function MemberAvatar({
  initials,
  color,
  host = false,
  online = true,
}: {
  initials: string
  color: string
  host?: boolean
  online?: boolean
}) {
  return (
    <span className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${color} text-[11px] font-bold text-white ring-2 ring-[#111317]`}>
      {initials}
      <span
        className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#111317] ${
          !online ? 'bg-white/30' : host ? 'bg-primary' : 'bg-emerald-400'
        }`}
      />
    </span>
  )
}

const CONNECTION_META = {
  idle: { label: 'Offline', dot: 'bg-white/40' },
  connecting: { label: 'Connecting…', dot: 'bg-amber-400' },
  connected: { label: 'Live', dot: 'bg-emerald-400' },
  reconnecting: { label: 'Reconnecting…', dot: 'bg-amber-400' },
  error: { label: 'Connection issue', dot: 'bg-rose-400' },
} as const

export default function WatchPartyRoom({ roomId, inviteToken, movieId, title, backdropPath, mediaType, season, episode }: WatchPartyRoomProps) {
  const { user, profile, loading: authLoading } = useAuth()
  const pathname = usePathname()
  const [tab, setTab] = useState<RoomTab>('chat')
  const [messageDraft, setMessageDraft] = useState('')
  const [commentDraft, setCommentDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [chatOpen, setChatOpen] = useState(true)
  const [chatOverlay, setChatOverlay] = useState(false)
  const [stageFullscreen, setStageFullscreen] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 767px)')
    const updateMobileLayout = () => {
      if (mobileQuery.matches) setChatOpen(false)
    }
    updateMobileLayout()
    mobileQuery.addEventListener('change', updateMobileLayout)
    return () => mobileQuery.removeEventListener('change', updateMobileLayout)
  }, [])

  useEffect(() => {
    const syncFullscreenState = () => {
      const isFullscreen = document.fullscreenElement === stageRef.current
      setStageFullscreen(isFullscreen)
      setChatOverlay(isFullscreen && chatOpen && prefersChatOverlay())
    }
    document.addEventListener('fullscreenchange', syncFullscreenState)
    return () => document.removeEventListener('fullscreenchange', syncFullscreenState)
  }, [chatOpen])

  const toggleStageFullscreen = () => {
    const stage = stageRef.current
    if (!stage) return
    if (document.fullscreenElement === stage) {
      void document.exitFullscreen().catch(() => undefined)
    } else {
      setChatOverlay(chatOpen && prefersChatOverlay())
      void stage.requestFullscreen().catch(() => setChatOverlay(false))
    }
  }

  const toggleRoomChat = () => {
    const nextOpen = !chatOpen
    setChatOpen(nextOpen)
    setChatOverlay(nextOpen && stageFullscreen && prefersChatOverlay())
  }

  const displayName =
    profile?.display_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'You'
  const initials = initialsFor(displayName)
  const ownColor = colorFor(user?.id ?? 'guest')

  const party = useWatchParty({
    roomId,
    inviteToken,
    userId: user?.id ?? null,
    displayName,
  })

  const contextRoom = party.room
  const contextMovieId = contextRoom ? String(contextRoom.tmdb_id) : movieId
  const contextTitle = contextRoom?.title ?? title
  const contextBackdrop = contextRoom?.backdrop_path ?? backdropPath
  const contextMediaType: 'movie' | 'tv' = (contextRoom?.media_type as 'movie' | 'tv' | undefined) ?? mediaType
  const contextSeason = contextRoom?.season ?? season
  const contextEpisode = contextRoom?.episode ?? episode
  const hostId = contextRoom?.host_id

  const chatMessages = useMemo(
    () =>
      party.messages.map((message) => ({
        id: String(message.id),
        name: message.author_name,
        initials: initialsFor(message.author_name),
        color: colorFor(message.user_id),
        text: message.body,
        time: timeFor(message.created_at),
        own: Boolean(user && message.user_id === user.id),
      })),
    [party.messages, user]
  )

  const sceneNotes = useMemo(
    () =>
      party.visibleComments.map((comment) => ({
        id: String(comment.id),
        name: comment.author_name,
        initials: initialsFor(comment.author_name),
        color: colorFor(comment.user_id),
        text: comment.body,
        positionSeconds: comment.position_seconds,
      })),
    [party.visibleComments]
  )

  const inviteUrl = party.inviteUrl || (typeof window === 'undefined' ? '' : window.location.href)
  const nextPath = inviteToken ? `${pathname}?t=${encodeURIComponent(inviteToken)}` : pathname
  const connection = CONNECTION_META[party.connection]

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this party invite link', inviteUrl)
    }
  }

  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = messageDraft.trim()
    if (!text) return
    emitWatchPartyAction(roomId, { type: 'chat:send', text })
    setMessageDraft('')
  }

  const sendReaction = (emoji: string) => {
    emitWatchPartyAction(roomId, { type: 'reaction:send', emoji })
  }

  const sendComment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = commentDraft.trim()
    if (!text) return
    emitWatchPartyAction(roomId, {
      type: 'comment:add',
      text,
      positionSeconds: party.positionSeconds,
      spoilerSafe: party.spoilerSafe,
    })
    setCommentDraft('')
  }

  const toggleFollowHost = () => {
    emitWatchPartyAction(roomId, { type: 'playback:follow', enabled: !party.followHost })
  }

  const syncToHost = () => {
    emitWatchPartyAction(roomId, { type: 'playback:sync', positionSeconds: party.hostPositionSeconds })
  }

  const playerHint =
    party.playerKind === 'seekable'
      ? party.isHost
        ? 'You control playback. Play, pause and seeks are broadcast; everyone following the host stays in step.'
        : 'Follow host keeps your player in step. Toggle it off to watch at your own pace.'
      : party.playerKind === 'embed'
        ? 'This server is a third-party embed. Chat, notes and reactions are live, but the provider does not expose play/pause or seek — true sync needs an HLS server (AniWaves / Anime Hindi).'
        : 'Preparing the player. Sync becomes available once a seekable stream is loaded.'

  const renderGate = () => {
    // While AuthProvider restores a session, do not flash the sign-in prompt.
    const gateStatus =
      authLoading && party.status !== 'ready' ? 'loading' : party.status
    const map: Record<string, { icon: ReactNode; title: string; body: string; action?: ReactNode }> = {
      loading: {
        icon: <Loader2 className="h-8 w-8 animate-spin text-primary" />,
        title: 'Opening the party',
        body: 'Checking the invite and preparing the room.',
      },
      joining: {
        icon: <Loader2 className="h-8 w-8 animate-spin text-primary" />,
        title: 'Joining the room',
        body: 'Syncing membership and the latest messages.',
      },
      needs_auth: {
        icon: <ShieldCheck className="h-8 w-8 text-primary" />,
        title: 'Sign in to join',
        body: 'You can preview the room, but chatting, notes and playback need an account.',
        action: (
          <Link href={`/login?next=${encodeURIComponent(nextPath)}`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-black transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[#111317]">
            Sign in and join
          </Link>
        ),
      },
      expired: {
        icon: <Clock3 className="h-8 w-8 text-amber-300" />,
        title: 'This invite has expired',
        body: 'Watch party rooms have a limited lifetime. Ask the host to start a new party.',
      },
      closed: {
        icon: <Radio className="h-8 w-8 text-white/60" />,
        title: 'The host ended this party',
        body: 'This room is closed. Start a fresh party from any movie or episode.',
      },
      full: {
        icon: <Users className="h-8 w-8 text-amber-300" />,
        title: 'This room is full',
        body: 'The host set a member limit for this party. Try again if someone leaves.',
      },
      invalid: {
        icon: <WifiOff className="h-8 w-8 text-rose-300" />,
        title: 'This invite is no longer valid',
        body: 'The link may be incomplete or the room no longer exists.',
      },
      rate_limited: {
        icon: <ShieldOff className="h-8 w-8 text-rose-300" />,
        title: 'Too many attempts',
        body: 'Wait a moment, then try joining again.',
        action: (
          <button type="button" onClick={party.retry} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10">
            Try again
          </button>
        ),
      },
      error: {
        icon: <WifiOff className="h-8 w-8 text-rose-300" />,
        title: 'Something went wrong',
        body: 'The room could not be loaded. Check your connection and retry.',
        action: (
          <button type="button" onClick={party.retry} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10">
            Try again
          </button>
        ),
      },
    }

    const content = map[gateStatus] ?? map.error
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#111317]/90 px-6 py-12 text-center shadow-2xl">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.04]">{content.icon}</div>
        <h2 className="font-display text-xl font-bold text-white">{content.title}</h2>
        <p className="max-w-md text-sm leading-6 text-white/55">{content.body}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {content.action}
          <Link href={contextMovieId ? `/${contextMediaType}/${contextMovieId}` : '/browse'} className="inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm text-white/65 transition-colors hover:text-white">
            Back to title
          </Link>
        </div>
      </div>
    )
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#090a0d] pb-12 pt-24 sm:pt-28">
      {contextBackdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-cover bg-center opacity-20 [mask-image:linear-gradient(to_bottom,black,transparent)]"
          style={{ backgroundImage: `url(https://image.tmdb.org/t/p/w1280${contextBackdrop})` }}
        />
      )}

      <div className="page-shell relative">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href={contextMovieId ? `/${contextMediaType}/${contextMovieId}` : '/browse'} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm text-white/65 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to title
          </Link>
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/65 backdrop-blur">
            <span className={`h-2 w-2 rounded-full ${connection.dot} ${party.connection === 'connected' ? 'animate-pulse' : ''}`} />
            {connection.label}
          </div>
        </div>

        <header className="mb-5 flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#111317]/90 p-4 shadow-2xl backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <Radio className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-xl font-bold text-white sm:text-2xl">Watch party</h1>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">Room {roomId.slice(0, 8)}</span>
              </div>
              <p className="mt-0.5 truncate text-sm text-white/55">{contextTitle} <span className="px-1 text-white/25">·</span> Share the moment, not just the link.</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <div className="flex items-center -space-x-2" aria-label={`${party.members.length} people in this room`}>
              {party.members.length > 0 ? (
                party.members.slice(0, 4).map((member) => (
                  <MemberAvatar
                    key={member.user_id}
                    initials={initialsFor(member.display_name)}
                    color={colorFor(member.user_id)}
                    host={member.user_id === hostId}
                    online={member.online}
                  />
                ))
              ) : (
                <MemberAvatar initials={initials} color={ownColor} host={party.isHost} />
              )}
            </div>
            <button type="button" onClick={copyInvite} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-black transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[#111317] sm:flex-none">
              {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
              {copied ? 'Invite copied' : 'Copy invite link'}
            </button>
            {party.isHost && party.isReady && (
              <button type="button" onClick={party.closeRoom} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-rose-300/20 bg-rose-300/10 px-3 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-300/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300">
                <Square className="h-3.5 w-3.5" /> End party
              </button>
            )}
          </div>
        </header>

        {!party.isReady ? (
          renderGate()
        ) : (
          <>
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-200/[0.045] px-3 py-2.5 text-xs leading-5 text-amber-100/70">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <p><span className="font-semibold text-amber-100">Live room.</span> {playerHint}</p>
            </div>

            {party.notice && (
              <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs leading-5 text-white/70">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <p>{party.notice}</p>
              </div>
            )}

            <div ref={stageRef} className={`watch-party-stage grid min-w-0 items-start gap-4 ${chatOpen ? 'chat-open lg:grid-cols-[minmax(0,1fr)_390px]' : 'grid-cols-1'} ${chatOverlay ? 'chat-overlay' : ''} lg:gap-5`}>
              <section className="watch-party-player-panel relative min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#111317] shadow-2xl" aria-label="Party player">
                <div className="watch-party-fullscreen-controls" aria-label="Fullscreen room controls">
                  <button type="button" onClick={toggleRoomChat} aria-pressed={chatOpen} aria-label={chatOpen ? 'Hide room chat' : 'Open room chat'} className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-black/75 px-3 text-xs font-semibold text-white backdrop-blur-md hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    {chatOpen ? <PanelRightClose className="h-4 w-4 text-primary" /> : <PanelRightOpen className="h-4 w-4 text-primary" />}
                    {chatOpen ? 'Hide chat' : 'Open chat'}
                  </button>
                  <button type="button" onClick={toggleStageFullscreen} aria-label={stageFullscreen ? 'Exit fullscreen' : 'Watch fullscreen'} title={stageFullscreen ? 'Exit fullscreen' : 'Watch fullscreen'} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/75 text-white backdrop-blur-md hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    {stageFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                  </button>
                </div>
                {contextMovieId ? (
                  <div className="watch-party-player-wrap p-3 sm:p-4">
                    <VideoPlayer
                      tmdbId={contextMovieId}
                      type={contextMediaType}
                      season={contextSeason || 1}
                      episode={contextEpisode || 1}
                      title={contextTitle}
                      watchPartyPlayerId={roomId}
                      watchPartyFullscreenTarget={stageRef}
                    />
                  </div>
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-black/40 p-6 text-center">
                    <Radio className="h-9 w-9 text-primary" />
                    <p className="font-semibold text-white">This room has no title attached</p>
                    <Link href="/browse" className="text-sm text-primary hover:underline">Choose a film</Link>
                  </div>
                )}

                <div className="watch-party-playback-panel border-t border-white/10 px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300"><Users className="h-4 w-4" /></span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">Party playback</p>
                        <p className="text-xs text-white/50">Host at {formatPosition(party.hostPositionSeconds)} <span className="px-1">·</span> You at {formatPosition(party.positionSeconds)}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button type="button" onClick={toggleRoomChat} aria-pressed={chatOpen} aria-label={chatOpen ? 'Hide room chat' : 'Open room chat'} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        {chatOpen ? <PanelRightClose className="h-3.5 w-3.5 text-primary" /> : <PanelRightOpen className="h-3.5 w-3.5 text-primary" />}
                        {chatOpen ? 'Hide chat' : 'Open chat'}
                      </button>
                      <button type="button" onClick={toggleStageFullscreen} aria-label={stageFullscreen ? 'Exit fullscreen' : 'Watch fullscreen'} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        {stageFullscreen ? <Minimize className="h-3.5 w-3.5 text-primary" /> : <Maximize className="h-3.5 w-3.5 text-primary" />}
                        {stageFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      </button>
                      <button type="button" onClick={toggleFollowHost} aria-pressed={party.followHost} className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${party.followHost ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200' : 'border-white/10 bg-white/[0.04] text-white/60 hover:text-white'}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${party.followHost ? 'bg-emerald-300' : 'bg-white/30'}`} />
                        Follow host {party.followHost ? 'on' : 'off'}
                      </button>
                      <button type="button" onClick={syncToHost} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <WandSparkles className="h-3.5 w-3.5 text-primary" /> Sync now
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3">
                    <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-white/40">React</span>
                    {WATCH_PARTY_REACTIONS.map((emoji) => (
                      <button key={emoji} type="button" onClick={() => sendReaction(emoji)} aria-label={`Send ${emoji} reaction`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-sm transition-colors hover:border-primary/30 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <span>{emoji}</span><span className="text-[11px] tabular-nums text-white/45">{party.reactionCounts[emoji] || 0}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {chatOpen && <aside className="watch-party-chat flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111317]/95 shadow-2xl sm:min-h-[520px] lg:sticky lg:top-24 lg:h-[min(760px,calc(100vh-8rem))]" aria-label="Party conversation">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-primary"><MessageCircle className="h-4 w-4" /></div>
                    <div>
                      <h2 className="text-sm font-semibold text-white">The room</h2>
                      <p className="text-[11px] text-white/45">{party.members.length} in the room · {party.onlineCount} online</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /> Here now</div>
                    <button type="button" onClick={toggleRoomChat} aria-label="Hide room chat" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"><PanelRightClose className="h-4 w-4" /></button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 border-b border-white/10 p-2">
                  <button type="button" onClick={() => setTab('chat')} aria-pressed={tab === 'chat'} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tab === 'chat' ? 'bg-white/10 text-white' : 'text-white/45 hover:bg-white/[0.04] hover:text-white/75'}`}>
                    <MessageCircle className="h-3.5 w-3.5" /> Chat <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{chatMessages.length}</span>
                  </button>
                  <button type="button" onClick={() => setTab('comments')} aria-pressed={tab === 'comments'} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tab === 'comments' ? 'bg-white/10 text-white' : 'text-white/45 hover:bg-white/[0.04] hover:text-white/75'}`}>
                    <Clock3 className="h-3.5 w-3.5" /> Scene notes <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{sceneNotes.length}</span>
                  </button>
                </div>

                {tab === 'chat' ? (
                  <>
                    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite" aria-label="Party chat messages">
                      <div className="mb-5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 text-center text-[11px] leading-5 text-white/45">
                        <span className="font-semibold text-white/70">Welcome to the room.</span> Keep reactions coming and let the film breathe.
                      </div>
                      {chatMessages.length === 0 && (
                        <p className="py-6 text-center text-xs text-white/45">No messages yet. Say hello.</p>
                      )}
                      {chatMessages.map((message) => (
                        <div key={message.id} className={`flex gap-2.5 ${message.own ? 'flex-row-reverse' : ''}`}>
                          <MemberAvatar initials={message.initials} color={message.color} />
                          <div className={`min-w-0 max-w-[84%] ${message.own ? 'text-right' : ''}`}>
                            <div className={`mb-1 flex items-center gap-2 text-[10px] text-white/40 ${message.own ? 'justify-end' : ''}`}>
                              <span className="font-semibold text-white/70">{message.own ? 'You' : message.name}</span><time>{message.time}</time>
                            </div>
                            <p className={`inline-block rounded-2xl px-3 py-2 text-left text-[13px] leading-5 ${message.own ? 'rounded-tr-md bg-primary/15 text-amber-50' : 'rounded-tl-md bg-white/[0.06] text-white/80'}`}>{message.text}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-white/10 p-3">
                      <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] text-white/40"><Sparkles className="h-3 w-3 text-primary" /> Be kind. No plot spoilers in chat.</div>
                      <form onSubmit={sendMessage} className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 p-1.5 focus-within:border-primary/40">
                        <input value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} maxLength={WATCH_PARTY_LIMITS.messageMaxLength} placeholder="Say something to the room…" aria-label="Write a chat message" className="min-h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-white outline-none placeholder:text-white/30" />
                        <button type="submit" disabled={!messageDraft.trim()} aria-label="Send message" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-black transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-4 w-4" /></button>
                      </form>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                      <div>
                        <p className="text-xs font-semibold text-white">Spoiler-safe notes</p>
                        <p className="mt-0.5 text-[10px] text-white/40">Your progress: {formatPosition(party.positionSeconds)}</p>
                      </div>
                      <button type="button" onClick={() => party.setSpoilerSafe(!party.spoilerSafe)} aria-pressed={party.spoilerSafe} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${party.spoilerSafe ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200' : 'border-rose-300/20 bg-rose-300/10 text-rose-200'}`}>
                        {party.spoilerSafe ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
                        {party.spoilerSafe ? 'Spoilers hidden' : 'Show all'}
                      </button>
                    </div>

                    <div className="border-b border-white/[0.07] px-4 py-3">
                      <div className="mb-2 flex items-center justify-between text-[10px] text-white/45">
                        <span>Move your progress point</span><span className="font-semibold tabular-nums text-primary">{formatPosition(party.positionSeconds)}</span>
                      </div>
                      <input type="range" min={0} max={WATCH_PARTY_LIMITS.maxPositionSeconds} step={1} value={party.positionSeconds} onChange={(event) => party.setPositionSeconds(Number(event.target.value))} aria-label="Your playback position for spoiler filtering" className="h-1.5 w-full cursor-pointer accent-amber-400" />
                    </div>

                    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite" aria-label="Timestamped scene comments">
                      {party.hiddenCommentCount > 0 && party.spoilerSafe && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-200/[0.045] p-3 text-[11px] leading-5 text-amber-100/70">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                          <p><span className="font-semibold text-amber-100">{party.hiddenCommentCount} future {party.hiddenCommentCount === 1 ? 'note is' : 'notes are'} hidden</span> until you reach that part.</p>
                        </div>
                      )}
                      {sceneNotes.map((comment) => (
                        <article key={comment.id} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                          <div className="mb-2 flex items-center gap-2">
                            <MemberAvatar initials={comment.initials} color={comment.color} />
                            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white/75">{comment.name}</span>
                            <button type="button" onClick={() => party.setPositionSeconds(comment.positionSeconds)} className="inline-flex min-h-8 items-center gap-1 rounded-md bg-primary/10 px-2 text-[11px] font-bold tabular-nums text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Move progress to ${formatPosition(comment.positionSeconds)}`}>
                              <Clock3 className="h-3 w-3" />{formatPosition(comment.positionSeconds)}
                            </button>
                          </div>
                          <p className="pl-10 text-xs leading-5 text-white/65">{comment.text}</p>
                        </article>
                      ))}
                      {sceneNotes.length === 0 && <p className="py-8 text-center text-xs text-white/45">No notes before this point yet. Add the first one.</p>}
                    </div>
                    <div className="border-t border-white/10 p-3">
                      <form onSubmit={sendComment} className="rounded-xl border border-white/10 bg-black/25 p-2 focus-within:border-primary/40">
                        <textarea value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} maxLength={WATCH_PARTY_LIMITS.commentMaxLength} rows={2} placeholder="Leave a note at this moment…" aria-label={`Write a scene note at ${formatPosition(party.positionSeconds)}`} className="w-full resize-none bg-transparent px-1.5 py-1 text-xs leading-5 text-white outline-none placeholder:text-white/30" />
                        <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2">
                          <span className="text-[10px] text-white/35">Tagged at {formatPosition(party.positionSeconds)}</span>
                          <button type="submit" disabled={!commentDraft.trim()} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[11px] font-bold text-black transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-3 w-3" /> Add note</button>
                        </div>
                      </form>
                    </div>
                  </>
                )}
              </aside>}
            </div>
          </>
        )}

        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[10px] text-white/30">
          <Heart className="h-3 w-3 text-rose-300/70" /> Made for watching together <span className="px-1">·</span> Invite code {roomId.slice(0, 8)}
        </p>
      </div>
    </main>
  )
}
