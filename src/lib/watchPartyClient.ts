'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { initializeSupabase } from '@/lib/supabase/client'
import {
  countHiddenComments,
  deriveHostPosition,
  filterCommentsForProgress,
  isAllowedReaction,
  validateCommentText,
  validateMessageText,
  validatePositionSeconds,
  WATCH_PARTY_LIMITS,
  type WatchPartyComment,
  type WatchPartyMember,
  type WatchPartyMembership,
  type WatchPartyMessage,
  type WatchPartyPlayback,
  type WatchPartyRoom,
} from '@/lib/watchParty'
import {
  emitWatchPartyEvent,
  getWatchPartyPlayer,
  subscribeWatchPartyActions,
  subscribeWatchPartyPlayer,
  type WatchPartyConnectionStatus,
  type WatchPartyJoinStatus,
  type WatchPartyOnlineMember,
  type WatchPartyPlaybackBroadcast,
  type WatchPartyPlayerAdapter,
  type WatchPartyPlayerKind,
} from '@/lib/watchPartyProtocol'

interface UseWatchPartyOptions {
  roomId: string
  inviteToken: string | null
  userId: string | null
  displayName: string | null
}

interface PreviewResponse {
  ok?: boolean
  status?: string
  room?: WatchPartyRoom | null
  hostName?: string
  memberCount?: number
  isMember?: boolean
}

interface JoinResponse {
  ok?: boolean
  status?: string
  membership?: WatchPartyMembership | null
  room?: Record<string, unknown> | null
}

interface MessageResponse {
  ok?: boolean
  error?: string
  message?: WatchPartyMessage
}

interface CommentResponse {
  ok?: boolean
  error?: string
  comment?: WatchPartyComment
}

interface CommentsResponse {
  ok?: boolean
  error?: string
  comments?: WatchPartyComment[]
  hidden_count?: number
  total?: number
}

const ROOM_COLUMNS =
  'id, host_id, tmdb_id, media_type, title, backdrop_path, season, episode, capacity, status, created_at, expires_at, closed_at'

const parseResponse = async <T,>(response: Response): Promise<T | null> => {
  try {
    return (await response.json()) as T
  } catch {
    return null
  }
}

export function useWatchParty({ roomId, inviteToken, userId, displayName }: UseWatchPartyOptions) {
  const [status, setStatus] = useState<WatchPartyJoinStatus>('loading')
  const [connection, setConnection] = useState<WatchPartyConnectionStatus>('idle')
  const [room, setRoom] = useState<WatchPartyRoom | null>(null)
  const [membership, setMembership] = useState<WatchPartyMembership | null>(null)
  const [members, setMembers] = useState<WatchPartyMember[]>([])
  const [onlineIds, setOnlineIds] = useState<Set<string>>(() => new Set())
  const [messages, setMessages] = useState<WatchPartyMessage[]>([])
  const [comments, setComments] = useState<WatchPartyComment[]>([])
  const [serverHiddenCount, setServerHiddenCount] = useState(0)
  const [playback, setPlayback] = useState<WatchPartyPlayback | null>(null)
  const [hostPositionSeconds, setHostPositionSeconds] = useState(0)
  const [positionSeconds, setPositionSecondsState] = useState(0)
  const [spoilerSafe, setSpoilerSafeState] = useState(true)
  const [followHost, setFollowHost] = useState(true)
  const [playerKind, setPlayerKind] = useState<WatchPartyPlayerKind>('none')
  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [inviteUrl, setInviteUrl] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const positionRef = useRef(0)
  const spoilerSafeRef = useRef(true)
  const followHostRef = useRef(true)
  const playbackRef = useRef<WatchPartyPlayback | null>(null)
  const displayNameRef = useRef(displayName)
  const lastReactionRef = useRef(0)
  const commentReloaderRef = useRef<((max: number | null) => void) | null>(null)
  const syncRef = useRef<() => void>(() => {})
  const toggleFollowRef = useRef<() => void>(() => {})
  const closeRoomRef = useRef<() => void>(() => {})

  displayNameRef.current = displayName

  const updatePlayback = useCallback((next: WatchPartyPlayback | null) => {
    playbackRef.current = next
    setPlayback(next)
    setHostPositionSeconds(deriveHostPosition(next))
  }, [])

  const setPositionSeconds = useCallback((seconds: number) => {
    const validated = validatePositionSeconds(seconds)
    if (!validated.ok) return
    positionRef.current = validated.value
    setPositionSecondsState(validated.value)
    if (spoilerSafeRef.current) commentReloaderRef.current?.(validated.value)
  }, [])

  const setSpoilerSafe = useCallback((next: boolean) => {
    spoilerSafeRef.current = next
    setSpoilerSafeState(next)
    commentReloaderRef.current?.(next ? positionRef.current : null)
  }, [])

  const toggleFollowHost = useCallback(() => toggleFollowRef.current(), [])
  const syncToHost = useCallback(() => syncRef.current(), [])
  const closeRoom = useCallback(() => closeRoomRef.current(), [])
  const retry = useCallback(() => setReloadKey((key) => key + 1), [])

  // Invite URL is built after mount so it never differs between SSR and client.
  useEffect(() => {
    if (typeof window === 'undefined' || !inviteToken) return
    setInviteUrl(
      `${window.location.origin}/watch-party/${roomId}?t=${encodeURIComponent(inviteToken)}`
    )
  }, [roomId, inviteToken])

  // Transport: resolve invite -> join -> connect Realtime. Every trusted write
  // goes through an RPC or route handler; this effect only orchestrates state.
  useEffect(() => {
    let cancelled = false
    let cleanupResources: (() => void) | null = null

    const start = async () => {
    const supabase = await initializeSupabase()
    if (cancelled) return
    let channel: RealtimeChannel | null = null
    let touchTimer: ReturnType<typeof setInterval> | null = null
    let unsubscribeRegistry: (() => void) | null = null
    let unsubscribeAdapterState: (() => void) | null = null
    let unsubscribeActions: (() => void) | null = null
    let commentReloadTimer: ReturnType<typeof setTimeout> | null = null
    let subscribedOnce = false
    let isHost = false
    let loadedCommentMax: number | null = null
    let lastPublish = { at: 0, position: 0, isPlaying: false }
    let lastPersistAt = 0
    let lastAdapterStateAt = 0
    const messageIds = new Set<number>()
    const commentIds = new Set<number>()
    const display = displayNameRef.current || 'You'

    setNotice(null)
    setMembers([])
    setOnlineIds(new Set())
    setMessages([])
    setComments([])
    setServerHiddenCount(0)
    setReactionCounts({})
    updatePlayback(null)

    if (!supabase) {
      setStatus('error')
      setNotice('Accounts are not configured on this deployment.')
      return
    }

    const setJoinStatus = (next: WatchPartyJoinStatus, detail?: string) => {
      setStatus(next)
      emitWatchPartyEvent(roomId, { type: 'room:status', status: next, detail })
    }

    const appendMessage = (message: WatchPartyMessage) => {
      if (cancelled || messageIds.has(message.id)) return
      messageIds.add(message.id)
      setMessages((current) => [...current, message].slice(-WATCH_PARTY_LIMITS.defaultMessagePageSize))
      emitWatchPartyEvent(roomId, { type: 'chat:message', message })
    }

    const appendComment = (comment: WatchPartyComment) => {
      if (cancelled || commentIds.has(comment.id)) return
      commentIds.add(comment.id)
      setComments((current) => [...current, comment])
      emitWatchPartyEvent(roomId, { type: 'comment:added', comment })
    }

    const applyPlaybackToAdapter = (state: WatchPartyPlayback) => {
      const adapter = getWatchPartyPlayer(roomId)
      if (!adapter || adapter.kind !== 'seekable') return
      const target = deriveHostPosition(state)
      const current = adapter.getState()
      if (Math.abs(current.positionSeconds - target) > 1.5) adapter.seek(target)
      if (state.is_playing && !current.isPlaying) adapter.play()
      if (!state.is_playing && current.isPlaying) adapter.pause()
    }

    const loadComments = async (maxPosition: number | null) => {
      const { data, error } = await supabase.rpc('watch_party_list_comments', {
        p_room_id: roomId,
        p_max_position_seconds: maxPosition,
      })
      if (cancelled || error) return
      const result = (data ?? {}) as CommentsResponse
      if (!result.ok) return
      const list = Array.isArray(result.comments) ? result.comments : []
      commentIds.clear()
      list.forEach((comment) => commentIds.add(comment.id))
      setComments(list)
      setServerHiddenCount(result.hidden_count ?? 0)
      loadedCommentMax = maxPosition
    }

    commentReloaderRef.current = (maxPosition: number | null) => {
      if (commentReloadTimer) clearTimeout(commentReloadTimer)
      commentReloadTimer = setTimeout(() => {
        void loadComments(maxPosition)
      }, 900)
    }

    const fetchMembers = async () => {
      const { data, error } = await supabase
        .from('watch_party_members')
        .select('*')
        .eq('room_id', roomId)
      if (cancelled || error) return
      setMembers((data ?? []) as WatchPartyMember[])
    }

    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from('watch_party_messages')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: true })
        .limit(WATCH_PARTY_LIMITS.defaultMessagePageSize)
      if (cancelled || error) return
      const list = (data ?? []) as WatchPartyMessage[]
      messageIds.clear()
      list.forEach((message) => messageIds.add(message.id))
      setMessages(list)
    }

    const fetchPlayback = async (): Promise<WatchPartyPlayback | null> => {
      const { data, error } = await supabase
        .from('watch_party_playback')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle()
      if (cancelled || error) return null
      const next = (data ?? null) as WatchPartyPlayback | null
      updatePlayback(next)
      return next
    }

    const publishPlayback = (state: { positionSeconds: number; isPlaying: boolean }) => {
      if (!channel || !isHost) return
      const now = Date.now()
      const expected = lastPublish.position + (lastPublish.isPlaying ? (now - lastPublish.at) / 1000 : 0)
      const meaningful =
        state.isPlaying !== lastPublish.isPlaying ||
        Math.abs(state.positionSeconds - expected) > 2.5
      if (!meaningful && now - lastPublish.at < 1_000) return

      lastPublish = { at: now, position: state.positionSeconds, isPlaying: state.isPlaying }
      void channel.send({
        type: 'broadcast',
        event: 'playback',
        payload: {
          positionSeconds: Math.max(0, Math.floor(state.positionSeconds)),
          isPlaying: state.isPlaying,
          at: now,
        } satisfies WatchPartyPlaybackBroadcast,
      })

      if (meaningful || now - lastPersistAt > 10_000) {
        lastPersistAt = now
        void supabase.rpc('watch_party_update_playback', {
          p_room_id: roomId,
          p_position_seconds: Math.max(0, Math.floor(state.positionSeconds)),
          p_is_playing: state.isPlaying,
        })
      }
    }

    const sendReaction = (emoji: string) => {
      if (!isAllowedReaction(emoji) || !channel) return
      const now = Date.now()
      if (now - lastReactionRef.current < 300) return
      lastReactionRef.current = now
      void channel.send({
        type: 'broadcast',
        event: 'reaction',
        payload: { emoji, user_id: userId, display_name: display, at: now },
      })
      setReactionCounts((current) => ({ ...current, [emoji]: (current[emoji] || 0) + 1 }))
      emitWatchPartyEvent(roomId, {
        type: 'reaction:received',
        emoji,
        userId: userId as string,
        displayName: display,
        at: now,
      })
    }

    const sendMessage = async (text: string) => {
      const validated = validateMessageText(text)
      if (!validated.ok) {
        setNotice(validated.error === 'too_long' ? 'Message is too long.' : 'Write something first.')
        return
      }
      const { data, error } = await supabase.rpc('watch_party_send_message', {
        p_room_id: roomId,
        p_body: validated.value,
      })
      if (error) {
        setNotice('Message could not be sent. Try again.')
        return
      }
      const result = (data ?? {}) as MessageResponse
      if (!result.ok || !result.message) {
        setNotice(
          result.error === 'rate_limited'
            ? 'Slow down a little — you are sending too fast.'
            : 'Message could not be sent.'
        )
        return
      }
      appendMessage(result.message)
    }

    const sendComment = async (text: string, position: number) => {
      const validated = validateCommentText(text)
      if (!validated.ok) {
        setNotice(validated.error === 'too_long' ? 'Note is too long.' : 'Write a note first.')
        return
      }
      const positionResult = validatePositionSeconds(position)
      if (!positionResult.ok) {
        setNotice('Invalid note timestamp.')
        return
      }
      const { data, error } = await supabase.rpc('watch_party_add_comment', {
        p_room_id: roomId,
        p_body: validated.value,
        p_position_seconds: positionResult.value,
      })
      if (error) {
        setNotice('Note could not be saved. Try again.')
        return
      }
      const result = (data ?? {}) as CommentResponse
      if (!result.ok || !result.comment) {
        setNotice(
          result.error === 'rate_limited' ? 'Slow down a little — too many notes.' : 'Note could not be saved.'
        )
        return
      }
      appendComment(result.comment)
    }

    closeRoomRef.current = async () => {
      const response = await fetch(`/api/watch-party/rooms/${roomId}/close`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: '{}',
      })
      const result = await parseResponse<{ ok?: boolean; error?: string }>(response)
      if (cancelled) return
      if (!result?.ok) {
        setNotice(result?.error === 'not_host' ? 'Only the host can end this party.' : 'Could not end the party.')
        return
      }
      setJoinStatus('closed')
      emitWatchPartyEvent(roomId, { type: 'room:closed' })
      void channel?.send({ type: 'broadcast', event: 'room:closed', payload: {} })
    }

    syncRef.current = () => {
      followHostRef.current = true
      setFollowHost(true)
      const adapter = getWatchPartyPlayer(roomId)
      if (!adapter || adapter.kind !== 'seekable') {
        setNotice('This player cannot seek or report playback, so sync is unavailable. Pick an HLS server to sync.')
        return
      }
      const base = playbackRef.current
      if (!base) return
      applyPlaybackToAdapter(base)
    }

    toggleFollowRef.current = () => {
      const next = !followHostRef.current
      followHostRef.current = next
      setFollowHost(next)
      if (next) syncRef.current()
    }

    const attachAdapter = (adapter: WatchPartyPlayerAdapter | null) => {
      unsubscribeAdapterState?.()
      unsubscribeAdapterState = null
      setPlayerKind(adapter?.kind ?? 'none')
      if (!adapter) return

      unsubscribeAdapterState = adapter.subscribe((state) => {
        positionRef.current = state.positionSeconds
        const now = Date.now()
        if (now - lastAdapterStateAt > 800) {
          lastAdapterStateAt = now
          setPositionSecondsState(state.positionSeconds)
        }
        if (adapter.kind === 'seekable' && isHost) {
          publishPlayback({ positionSeconds: state.positionSeconds, isPlaying: state.isPlaying })
        }
        // Pull in newly unlocked spoiler-safe notes as the viewer advances.
        if (
          adapter.kind === 'seekable' &&
          spoilerSafeRef.current &&
          loadedCommentMax !== null &&
          state.positionSeconds > loadedCommentMax + 120
        ) {
          commentReloaderRef.current?.(Math.floor(state.positionSeconds))
        }
      })

      // First registered adapter: a following guest should jump to the host.
      if (!isHost && followHostRef.current && playbackRef.current) {
        applyPlaybackToAdapter(playbackRef.current)
      }
    }

    const connectRealtime = () => {
      const realtime = supabase.channel(`watch-party:${roomId}`, {
        config: { private: true, presence: { key: userId as string } },
      })
      channel = realtime

      realtime
        .on('presence', { event: 'sync' }, () => {
          setOnlineIds(new Set(Object.keys(realtime.presenceState())))
        })
        .on('presence', { event: 'join' }, () => {
          setOnlineIds(new Set(Object.keys(realtime.presenceState())))
        })
        .on('presence', { event: 'leave' }, () => {
          setOnlineIds(new Set(Object.keys(realtime.presenceState())))
        })
        .on('broadcast', { event: 'reaction' }, ({ payload }) => {
          const emoji = (payload as { emoji?: string })?.emoji
          if (!isAllowedReaction(emoji)) return
          const userIdFromPayload = String((payload as { user_id?: string })?.user_id ?? '')
          const name = String((payload as { display_name?: string })?.display_name ?? 'Guest')
          setReactionCounts((current) => ({ ...current, [emoji]: (current[emoji] || 0) + 1 }))
          emitWatchPartyEvent(roomId, {
            type: 'reaction:received',
            emoji,
            userId: userIdFromPayload,
            displayName: name,
            at: Date.now(),
          })
        })
        .on('broadcast', { event: 'playback' }, ({ payload }) => {
          const data = payload as WatchPartyPlaybackBroadcast
          if (!data || typeof data.positionSeconds !== 'number') return
          const snapshot: WatchPartyPlayback = {
            room_id: roomId,
            position_seconds: Math.max(0, Math.floor(data.positionSeconds)),
            is_playing: Boolean(data.isPlaying),
            updated_by: null,
            updated_at: new Date(data.at ?? Date.now()).toISOString(),
          }
          updatePlayback(snapshot)
          emitWatchPartyEvent(roomId, { type: 'playback', playback: snapshot, source: 'broadcast' })
          if (!isHost && followHostRef.current) applyPlaybackToAdapter(snapshot)
        })
        .on('broadcast', { event: 'room:closed' }, () => {
          setJoinStatus('closed')
          emitWatchPartyEvent(roomId, { type: 'room:closed' })
        })
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'watch_party_messages', filter: `room_id=eq.${roomId}` },
          (payload) => appendMessage(payload.new as unknown as WatchPartyMessage)
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'watch_party_comments', filter: `room_id=eq.${roomId}` },
          (payload) => appendComment(payload.new as unknown as WatchPartyComment)
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'watch_party_playback', filter: `room_id=eq.${roomId}` },
          (payload) => {
            const next = payload.new as unknown as WatchPartyPlayback
            updatePlayback(next)
            emitWatchPartyEvent(roomId, { type: 'playback', playback: next, source: 'snapshot' })
            if (!isHost && followHostRef.current) applyPlaybackToAdapter(next)
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'watch_party_members', filter: `room_id=eq.${roomId}` },
          () => {
            void fetchMembers()
          }
        )
        .subscribe((channelStatus) => {
          if (cancelled) return
          if (channelStatus === 'SUBSCRIBED') {
            setConnection('connected')
            emitWatchPartyEvent(roomId, { type: 'connection', status: 'connected' })
            void realtime.track({
              user_id: userId,
              display_name: display,
              online_at: new Date().toISOString(),
            })
            if (subscribedOnce) {
              // Reconnect: fill any gaps that occurred while offline.
              void fetchMembers()
              void fetchMessages()
              void fetchPlayback()
              void loadComments(spoilerSafeRef.current ? positionRef.current : null)
            }
            subscribedOnce = true
          } else if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
            setConnection('reconnecting')
            emitWatchPartyEvent(roomId, { type: 'connection', status: 'reconnecting' })
          } else if (channelStatus === 'CLOSED') {
            setConnection('idle')
          }
        })
    }

    const run = async () => {
      setStatus('loading')
      setConnection('idle')

      if (!inviteToken) {
        setJoinStatus('invalid', 'Missing invite token')
        return
      }

      const previewResponse = await fetch(
        `/api/watch-party/rooms/${roomId}?t=${encodeURIComponent(inviteToken)}`,
        { cache: 'no-store', credentials: 'same-origin' }
      )
      const preview = await parseResponse<PreviewResponse>(previewResponse)
      if (cancelled) return
      if (preview?.room) setRoom(preview.room)

      const previewStatus = preview?.status
      if (previewStatus && previewStatus !== 'ok') {
        // Existing members may re-enter a full room; everyone else sees "full".
        if (!(previewStatus === 'full' && preview?.isMember)) {
          setJoinStatus(previewStatus as WatchPartyJoinStatus)
          return
        }
      }

      if (!userId) {
        setJoinStatus('needs_auth')
        return
      }

      setJoinStatus('joining')
      const joinResponse = await fetch(`/api/watch-party/rooms/${roomId}/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ inviteToken, displayName: display }),
      })
      const joined = await parseResponse<JoinResponse>(joinResponse)
      if (cancelled) return

      if (!joined?.ok) {
        setJoinStatus((joined?.status ?? 'invalid') as WatchPartyJoinStatus)
        return
      }

      if (joined.membership) setMembership(joined.membership)

      const { data: roomRow } = await supabase
        .from('watch_party_rooms')
        .select(ROOM_COLUMNS)
        .eq('id', roomId)
        .maybeSingle()
      if (cancelled) return
      const resolvedRoom = (roomRow as WatchPartyRoom | null) ?? preview?.room ?? null
      if (resolvedRoom) setRoom(resolvedRoom)
      isHost = Boolean(resolvedRoom && resolvedRoom.host_id === userId)

      setJoinStatus('ready')
      if (resolvedRoom) {
        emitWatchPartyEvent(roomId, {
          type: 'room:ready',
          room: resolvedRoom,
          membership:
            joined.membership ?? {
              role: isHost ? 'host' : 'guest',
              display_name: display,
              joined_at: new Date().toISOString(),
            },
          inviteUrl: typeof window === 'undefined'
            ? ''
            : `${window.location.origin}/watch-party/${roomId}?t=${encodeURIComponent(inviteToken)}`,
        })
      }

      await Promise.all([fetchMembers(), fetchMessages()])
      if (cancelled) return
      const initialPlayback = await fetchPlayback()
      if (cancelled) return

      const guess = deriveHostPosition(initialPlayback)
      positionRef.current = guess
      setPositionSecondsState(guess)
      await loadComments(spoilerSafeRef.current ? guess : null)
      if (cancelled) return

      setConnection('connecting')
      emitWatchPartyEvent(roomId, { type: 'connection', status: 'connecting' })
      connectRealtime()
      unsubscribeRegistry = subscribeWatchPartyPlayer(roomId, (adapter) => {
        attachAdapter(adapter)
      })

      unsubscribeActions = subscribeWatchPartyActions(roomId, (action) => {
        if (action.type === 'chat:send') {
          void sendMessage(action.text)
        } else if (action.type === 'reaction:send') {
          sendReaction(action.emoji)
        } else if (action.type === 'comment:add') {
          void sendComment(action.text, action.positionSeconds)
          positionRef.current = action.positionSeconds
          setPositionSecondsState(action.positionSeconds)
        } else if (action.type === 'playback:follow') {
          followHostRef.current = action.enabled
          setFollowHost(action.enabled)
          if (action.enabled) syncRef.current()
        } else if (action.type === 'playback:sync') {
          positionRef.current = action.positionSeconds
          setPositionSecondsState(action.positionSeconds)
          syncRef.current()
        } else if (action.type === 'room:close') {
          closeRoomRef.current()
        }
      })

      // Membership heartbeat keeps capacity accurate across disconnects.
      touchTimer = setInterval(() => {
        void supabase.rpc('watch_party_touch_member', { p_room_id: roomId })
      }, 45_000)
    }

    cleanupResources = () => {
      unsubscribeActions?.()
      unsubscribeRegistry?.()
      unsubscribeAdapterState?.()
      if (touchTimer) clearInterval(touchTimer)
      if (commentReloadTimer) clearTimeout(commentReloadTimer)
      commentReloaderRef.current = null
      if (channel) {
        void supabase.removeChannel(channel)
        channel = null
      }
    }

    void run()
    }

    void start().catch(() => {
      if (!cancelled) {
        setStatus('error')
        setNotice('The room could not connect. Check your connection and try again.')
      }
    })

    return () => {
      cancelled = true
      cleanupResources?.()
    }
  }, [roomId, inviteToken, userId, reloadKey, updatePlayback])

  // Tick the host clock so guests see the extrapolated position while playing.
  useEffect(() => {
    setHostPositionSeconds(deriveHostPosition(playback))
    if (!playback?.is_playing) return
    const timer = setInterval(() => setHostPositionSeconds(deriveHostPosition(playback)), 2_000)
    return () => clearInterval(timer)
  }, [playback])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4_000)
    return () => clearTimeout(timer)
  }, [notice])

  const isHost = Boolean(room && userId && room.host_id === userId)

  const onlineMembers: WatchPartyOnlineMember[] = useMemo(
    () =>
      members.map((member) => ({
        user_id: member.user_id,
        role: member.role,
        display_name: member.display_name,
        online: onlineIds.has(member.user_id),
      })),
    [members, onlineIds]
  )

  const visibleComments = useMemo(
    () => filterCommentsForProgress(comments, positionSeconds, spoilerSafe),
    [comments, positionSeconds, spoilerSafe]
  )

  const hiddenCommentCount = useMemo(
    () =>
      spoilerSafe
        ? serverHiddenCount + countHiddenComments(comments, positionSeconds, spoilerSafe)
        : 0,
    [comments, positionSeconds, spoilerSafe, serverHiddenCount]
  )

  useEffect(() => {
    emitWatchPartyEvent(roomId, { type: 'members', members: onlineMembers })
  }, [roomId, onlineMembers])

  return {
    status,
    connection,
    room,
    membership,
    inviteUrl,
    members: onlineMembers,
    onlineCount: onlineMembers.filter((member) => member.online).length,
    messages,
    visibleComments,
    hiddenCommentCount,
    spoilerSafe,
    setSpoilerSafe,
    playback,
    hostPositionSeconds,
    positionSeconds,
    setPositionSeconds,
    playerKind,
    followHost,
    toggleFollowHost,
    syncToHost,
    reactionCounts,
    isHost,
    notice,
    closeRoom,
    retry,
    isReady: status === 'ready',
  }
}
