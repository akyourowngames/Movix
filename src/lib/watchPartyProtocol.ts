/**
 * Watch party transport contract.
 *
 * Two typed seams keep the UI decoupled from the transport:
 *
 *   UI ──(window) "cinehindi:watch-party-action" ──▶ realtime transport
 *   realtime transport ──(window) "cinehindi:watch-party-event" ──▶ UI
 *
 * The current WatchPartyRoom already emits actions through
 * emitWatchPartyAction(). useWatchParty() (src/lib/watchPartyClient.ts)
 * subscribes to those actions, performs the Supabase work, and emits
 * WatchPartyServerEvent values back for any other listener.
 *
 * Player adapter contract
 * -----------------------
 * Providers differ in what they expose:
 *   - 'seekable': a media element we control (AniWaves / anime-hindi resolve to
 *     HLSPlayer). Position, play/pause and seek are reliable.
 *   - 'embed': a third-party iframe. We get no playback events and cannot seek.
 *     The UI must NOT claim real sync for these providers.
 *   - 'none': no player registered yet (e.g. resolver still loading).
 *
 * VideoPlayer registers an adapter under the room id (see registerWatchPartyPlayer)
 * whenever it is rendered with a watchPartyPlayerId. useWatchParty() reads that
 * registry to publish host state and to apply guest sync targets.
 */
import type {
  WatchPartyComment,
  WatchPartyMembership,
  WatchPartyMessage,
  WatchPartyPlayback,
  WatchPartyReaction,
  WatchPartyRoom,
} from './watchParty'

// ---------------------------------------------------------------------------
// UI → transport
// ---------------------------------------------------------------------------

export type WatchPartyAction =
  | { type: 'chat:send'; text: string }
  | { type: 'reaction:send'; emoji: string }
  | { type: 'playback:follow'; enabled: boolean }
  | { type: 'playback:sync'; positionSeconds: number }
  | { type: 'comment:add'; text: string; positionSeconds: number; spoilerSafe: boolean }
  | { type: 'room:close' }

export const WATCH_PARTY_ACTION_EVENT = 'cinehindi:watch-party-action'

/** Frontend transport seam. The realtime backend subscribes to this event. */
export function emitWatchPartyAction(roomId: string, action: WatchPartyAction) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(WATCH_PARTY_ACTION_EVENT, { detail: { roomId, action } })
  )
}

export function subscribeWatchPartyActions(
  roomId: string,
  handler: (action: WatchPartyAction) => void
): () => void {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ roomId: string; action: WatchPartyAction }>).detail
    if (!detail || detail.roomId !== roomId) return
    handler(detail.action)
  }
  window.addEventListener(WATCH_PARTY_ACTION_EVENT, listener)
  return () => window.removeEventListener(WATCH_PARTY_ACTION_EVENT, listener)
}

// ---------------------------------------------------------------------------
// Transport → UI
// ---------------------------------------------------------------------------

export type WatchPartyConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error'

export type WatchPartyJoinStatus =
  | 'loading'
  | 'needs_auth'
  | 'joining'
  | 'ready'
  | 'expired'
  | 'closed'
  | 'full'
  | 'invalid'
  | 'rate_limited'
  | 'error'

export interface WatchPartyOnlineMember {
  user_id: string
  role: 'host' | 'guest'
  display_name: string
  online: boolean
}

export type WatchPartyServerEvent =
  | { type: 'room:ready'; room: WatchPartyRoom; membership: WatchPartyMembership; inviteUrl: string }
  | { type: 'room:status'; status: WatchPartyJoinStatus; detail?: string }
  | { type: 'connection'; status: WatchPartyConnectionStatus; detail?: string }
  | { type: 'members'; members: WatchPartyOnlineMember[] }
  | { type: 'chat:message'; message: WatchPartyMessage }
  | {
      type: 'reaction:received'
      emoji: WatchPartyReaction | string
      userId: string
      displayName: string
      at: number
    }
  | { type: 'comment:added'; comment: WatchPartyComment }
  | { type: 'playback'; playback: WatchPartyPlayback; source: 'snapshot' | 'broadcast' }
  | { type: 'room:closed' }
  | { type: 'error'; code: string; message: string }

export const WATCH_PARTY_EVENT = 'cinehindi:watch-party-event'

export function emitWatchPartyEvent(roomId: string, event: WatchPartyServerEvent) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(WATCH_PARTY_EVENT, { detail: { roomId, event } }))
}

export function subscribeWatchPartyEvents(
  roomId: string,
  handler: (event: WatchPartyServerEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ roomId: string; event: WatchPartyServerEvent }>).detail
    if (!detail || detail.roomId !== roomId) return
    handler(detail.event)
  }
  window.addEventListener(WATCH_PARTY_EVENT, listener)
  return () => window.removeEventListener(WATCH_PARTY_EVENT, listener)
}

/** Wire payload of the throttled Realtime broadcast position update. */
export interface WatchPartyPlaybackBroadcast {
  positionSeconds: number
  isPlaying: boolean
  at: number
}

// ---------------------------------------------------------------------------
// Player adapter contract
// ---------------------------------------------------------------------------

export type WatchPartyPlayerKind = 'seekable' | 'embed' | 'none'

export interface WatchPartyPlayerState {
  positionSeconds: number
  isPlaying: boolean
  durationSeconds: number | null
  at: number
}

export interface WatchPartyPlayerAdapter {
  kind: Exclude<WatchPartyPlayerKind, 'none'>
  getState(): WatchPartyPlayerState
  play(): void
  pause(): void
  seek(positionSeconds: number): void
  subscribe(listener: (state: WatchPartyPlayerState) => void): () => void
  /** Release DOM listeners when the adapter is unregistered. */
  dispose?(): void
}

/** No-op adapter for third-party iframes: honest about what it cannot do. */
export function createEmbedWatchPartyPlayer(): WatchPartyPlayerAdapter {
  const state: WatchPartyPlayerState = {
    positionSeconds: 0,
    isPlaying: false,
    durationSeconds: null,
    at: Date.now(),
  }
  return {
    kind: 'embed',
    getState: () => state,
    play: () => {},
    pause: () => {},
    seek: () => {},
    subscribe: () => () => {},
  }
}

/**
 * Adapter around a controllable <video> element (HLSPlayer). Position, play,
 * pause and seek are reliable; this is the only provider class that supports
 * real watch party sync.
 */
export function createMediaElementWatchPartyPlayer(video: HTMLVideoElement): WatchPartyPlayerAdapter {
  const listeners = new Set<(state: WatchPartyPlayerState) => void>()
  let lastEmitAt = 0

  const readState = (): WatchPartyPlayerState => ({
    positionSeconds: Number.isFinite(video.currentTime) ? video.currentTime : 0,
    isPlaying: !video.paused && !video.ended,
    durationSeconds: Number.isFinite(video.duration) ? video.duration : null,
    at: Date.now(),
  })

  const emit = () => {
    const now = Date.now()
    if (now - lastEmitAt < 500) return
    lastEmitAt = now
    const state = readState()
    listeners.forEach((listener) => listener(state))
  }

  const events = ['timeupdate', 'play', 'pause', 'seeked', 'ended', 'loadedmetadata'] as const
  events.forEach((name) => video.addEventListener(name, emit))

  return {
    kind: 'seekable',
    getState: readState,
    play: () => {
      void video.play().catch(() => {})
    },
    pause: () => video.pause(),
    seek: (positionSeconds: number) => {
      const upperBound = Number.isFinite(video.duration) ? video.duration : positionSeconds
      video.currentTime = Math.max(0, Math.min(positionSeconds, upperBound))
    },
    subscribe: (listener) => {
      listeners.add(listener)
      listener(readState())
      return () => {
        listeners.delete(listener)
      }
    },
    dispose: () => {
      events.forEach((name) => video.removeEventListener(name, emit))
      listeners.clear()
    },
  }
}

const playerRegistry = new Map<string, WatchPartyPlayerAdapter>()
const playerListeners = new Map<string, Set<(adapter: WatchPartyPlayerAdapter | null) => void>>()

export function registerWatchPartyPlayer(
  roomId: string,
  adapter: WatchPartyPlayerAdapter
): () => void {
  playerRegistry.set(roomId, adapter)
  playerListeners.get(roomId)?.forEach((listener) => listener(adapter))

  return () => {
    if (playerRegistry.get(roomId) === adapter) {
      adapter.dispose?.()
      playerRegistry.delete(roomId)
      playerListeners.get(roomId)?.forEach((listener) => listener(null))
    }
  }
}

export function getWatchPartyPlayer(roomId: string): WatchPartyPlayerAdapter | null {
  return playerRegistry.get(roomId) ?? null
}

/** Fires immediately with the current adapter (or null), then on every change. */
export function subscribeWatchPartyPlayer(
  roomId: string,
  listener: (adapter: WatchPartyPlayerAdapter | null) => void
): () => void {
  let listeners = playerListeners.get(roomId)
  if (!listeners) {
    listeners = new Set()
    playerListeners.set(roomId, listeners)
  }
  listeners.add(listener)
  listener(playerRegistry.get(roomId) ?? null)

  return () => {
    const current = playerListeners.get(roomId)
    if (!current) return
    current.delete(listener)
    if (current.size === 0) playerListeners.delete(roomId)
  }
}
