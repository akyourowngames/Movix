/**
 * CineHindi watch party domain layer.
 *
 * Pure, dependency-free helpers shared by the browser, the route handlers and
 * the tests. Do not import Next.js, Node-only modules or React here.
 *
 * Security notes:
 *  - The raw invite token never reaches Postgres. Routes hash it with
 *    hashInviteToken() and send only the hex digest to the
 *    watch_party_* RPCs (see supabase/migrations/20261127000000_watch_party.sql).
 *  - Validation here mirrors the database checks. The database remains the
 *    authority; these helpers give fast feedback and keep payloads bounded.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type WatchPartyMediaType = 'movie' | 'tv'
export type WatchPartyRole = 'host' | 'guest'
export type WatchPartyRoomStatus = 'open' | 'closed'
export type WatchPartyPreviewStatus = 'ok' | 'expired' | 'closed' | 'full' | 'invalid'

export interface WatchPartyRoom {
  id: string
  host_id: string
  tmdb_id: number
  media_type: WatchPartyMediaType
  title: string
  backdrop_path: string | null
  season: number | null
  episode: number | null
  capacity: number
  status: WatchPartyRoomStatus
  created_at: string
  expires_at: string
  closed_at: string | null
}

export interface WatchPartyMember {
  room_id: string
  user_id: string
  role: WatchPartyRole
  display_name: string
  joined_at: string
  last_seen_at: string
}

export interface WatchPartyMessage {
  id: number
  room_id: string
  user_id: string
  author_name: string
  body: string
  created_at: string
}

export interface WatchPartyComment {
  id: number
  room_id: string
  user_id: string
  author_name: string
  body: string
  position_seconds: number
  created_at: string
}

export interface WatchPartyPlayback {
  room_id: string
  position_seconds: number
  is_playing: boolean
  updated_by: string | null
  updated_at: string
}

export interface WatchPartyMembership {
  role: WatchPartyRole
  display_name: string
  joined_at: string
}

export interface WatchPartyInvitePreview {
  status: WatchPartyPreviewStatus
  room: WatchPartyRoom | null
  hostName: string
  memberCount: number
  isMember: boolean
}

// ---------------------------------------------------------------------------
// Limits (must stay aligned with the SQL constraints)
// ---------------------------------------------------------------------------

export const WATCH_PARTY_LIMITS = {
  messageMaxLength: 400,
  commentMaxLength: 300,
  displayNameMaxLength: 40,
  titleMaxLength: 300,
  backdropMaxLength: 200,
  maxPositionSeconds: 86_400,
  minCapacity: 2,
  maxCapacity: 50,
  defaultCapacity: 8,
  minTtlMinutes: 15,
  maxTtlMinutes: 1_440,
  defaultTtlMinutes: 720,
  defaultMessagePageSize: 200,
  maxReactionCodepoints: 8,
} as const

export const WATCH_PARTY_REACTIONS = ['😂', '🔥', '❤️', '😮', '👏'] as const
export type WatchPartyReaction = (typeof WATCH_PARTY_REACTIONS)[number]

/** Query-string key that carries the invite token on /watch-party/[roomId]. */
export const WATCH_PARTY_INVITE_PARAM = 't'

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type WatchPartyValidationError =
  | 'empty'
  | 'too_long'
  | 'invalid_position'
  | 'invalid_name'
  | 'invalid_capacity'
  | 'invalid_ttl'
  | 'invalid_reaction'

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: WatchPartyValidationError }

// C0/C1 control characters, keeping tab/newline out of the removal set when
// callers want multi-line text.
const CONTROL_EXCEPT_NEWLINES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
const SINGLE_LINE_WHITESPACE = /\s+/g

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Collapse all whitespace to single spaces and trim. Used for chat + names. */
export const toSingleLine = (input: string) =>
  input.replace(CONTROL_EXCEPT_NEWLINES, ' ').replace(SINGLE_LINE_WHITESPACE, ' ').trim()

/** Keep newlines (scene notes) but drop other control characters. */
export const cleanMultiline = (input: string) =>
  input
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_EXCEPT_NEWLINES, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

export function validateMessageText(input: unknown): ValidationResult<string> {
  if (typeof input !== 'string') return { ok: false, error: 'empty' }
  const value = toSingleLine(input)
  if (value.length === 0) return { ok: false, error: 'empty' }
  if (value.length > WATCH_PARTY_LIMITS.messageMaxLength) return { ok: false, error: 'too_long' }
  return { ok: true, value }
}

export function validateCommentText(input: unknown): ValidationResult<string> {
  if (typeof input !== 'string') return { ok: false, error: 'empty' }
  const value = cleanMultiline(input)
  if (value.length === 0) return { ok: false, error: 'empty' }
  if (value.length > WATCH_PARTY_LIMITS.commentMaxLength) return { ok: false, error: 'too_long' }
  return { ok: true, value }
}

export function validateDisplayName(input: unknown): ValidationResult<string> {
  if (typeof input !== 'string') return { ok: false, error: 'invalid_name' }
  const value = toSingleLine(input).slice(0, WATCH_PARTY_LIMITS.displayNameMaxLength)
  if (value.length === 0) return { ok: false, error: 'invalid_name' }
  return { ok: true, value }
}

export function validatePositionSeconds(input: unknown): ValidationResult<number> {
  const parsed = typeof input === 'number' ? input : Number(input)
  if (!Number.isFinite(parsed)) return { ok: false, error: 'invalid_position' }
  const value = Math.floor(parsed)
  if (value < 0 || value > WATCH_PARTY_LIMITS.maxPositionSeconds) {
    return { ok: false, error: 'invalid_position' }
  }
  return { ok: true, value }
}

export function validateCapacity(input: unknown): ValidationResult<number> {
  const parsed = typeof input === 'number' ? input : Number(input)
  if (!Number.isFinite(parsed)) return { ok: false, error: 'invalid_capacity' }
  const value = Math.trunc(parsed)
  if (value < WATCH_PARTY_LIMITS.minCapacity || value > WATCH_PARTY_LIMITS.maxCapacity) {
    return { ok: false, error: 'invalid_capacity' }
  }
  return { ok: true, value }
}

export function validateTtlMinutes(input: unknown): ValidationResult<number> {
  if (input === undefined || input === null) {
    return { ok: true, value: WATCH_PARTY_LIMITS.defaultTtlMinutes }
  }
  const parsed = typeof input === 'number' ? input : Number(input)
  if (!Number.isFinite(parsed)) return { ok: false, error: 'invalid_ttl' }
  const value = Math.trunc(parsed)
  if (value < WATCH_PARTY_LIMITS.minTtlMinutes || value > WATCH_PARTY_LIMITS.maxTtlMinutes) {
    return { ok: false, error: 'invalid_ttl' }
  }
  return { ok: true, value }
}

export function isAllowedReaction(input: unknown): input is WatchPartyReaction {
  if (typeof input !== 'string') return false
  if (input.length === 0 || input.length > 32) return false
  if (Array.from(input).length > WATCH_PARTY_LIMITS.maxReactionCodepoints) return false
  return (WATCH_PARTY_REACTIONS as readonly string[]).includes(input)
}

// ---------------------------------------------------------------------------
// Invite tokens
// ---------------------------------------------------------------------------

const INVITE_TOKEN_BYTES = 32
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43,128}$/
const INVITE_TOKEN_HASH_PATTERN = /^[a-f0-9]{64}$/

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

// Isomorphic, unpadded base64url so this module works in the browser, Node and
// edge runtimes without Buffer/btoa assumptions.
const bytesToBase64Url = (bytes: Uint8Array): string => {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined
    out += BASE64URL_ALPHABET[b0 >> 2]
    out += BASE64URL_ALPHABET[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)]
    if (b1 === undefined) break
    out += BASE64URL_ALPHABET[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)]
    if (b2 === undefined) break
    out += BASE64URL_ALPHABET[b2 & 0x3f]
  }
  return out
}

/** 256-bit, URL-safe invite token. Never stored in the database as-is. */
export function generateInviteToken(): string {
  const bytes = new Uint8Array(INVITE_TOKEN_BYTES)
  globalThis.crypto.getRandomValues(bytes)
  return bytesToBase64Url(bytes)
}

export function isValidInviteToken(token: unknown): token is string {
  return typeof token === 'string' && INVITE_TOKEN_PATTERN.test(token)
}

export function isValidInviteTokenHash(hash: unknown): hash is string {
  return typeof hash === 'string' && INVITE_TOKEN_HASH_PATTERN.test(hash)
}

/** SHA-256 hex digest. The only invite material Postgres ever sees. */
export async function hashInviteToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

// ---------------------------------------------------------------------------
// Authorization helpers
// ---------------------------------------------------------------------------

/**
 * Host authority is derived ONLY from the server-issued room.host_id. A role
 * string supplied by a client (presence payload, local state, query param) is
 * never consulted. The database functions enforce the same rule.
 */
export function isWatchPartyHost(
  room: Pick<WatchPartyRoom, 'host_id'> | null | undefined,
  userId: string | null | undefined
): boolean {
  return Boolean(room?.host_id && userId && room.host_id === userId)
}

/** Playback control is host-only; mirrors watch_party_update_playback(). */
export function canControlHostPlayback(
  room: Pick<WatchPartyRoom, 'host_id'> | null | undefined,
  userId: string | null | undefined
): boolean {
  return isWatchPartyHost(room, userId)
}

// ---------------------------------------------------------------------------
// Spoiler filtering + playback helpers
// ---------------------------------------------------------------------------

/**
 * Spoiler-safe default: only show notes at or before the viewer's progress.
 * When spoilerSafe is false the caller has explicitly opted into reveals.
 * The server applies the same rule in watch_party_list_comments().
 */
export function filterCommentsForProgress<T extends { position_seconds: number }>(
  comments: readonly T[],
  progressSeconds: number,
  spoilerSafe: boolean
): T[] {
  if (!spoilerSafe) return [...comments]
  const cutoff = clamp(Math.floor(progressSeconds), 0, WATCH_PARTY_LIMITS.maxPositionSeconds)
  return comments.filter((comment) => comment.position_seconds <= cutoff)
}

export function countHiddenComments<T extends { position_seconds: number }>(
  comments: readonly T[],
  progressSeconds: number,
  spoilerSafe: boolean
): number {
  if (!spoilerSafe) return 0
  const cutoff = clamp(Math.floor(progressSeconds), 0, WATCH_PARTY_LIMITS.maxPositionSeconds)
  return comments.filter((comment) => comment.position_seconds > cutoff).length
}

/** Extrapolate the host's current position from the last persisted snapshot. */
export function deriveHostPosition(
  playback: Pick<WatchPartyPlayback, 'position_seconds' | 'is_playing' | 'updated_at'> | null,
  nowMs: number = Date.now()
): number {
  if (!playback) return 0
  const base = clamp(Math.floor(playback.position_seconds), 0, WATCH_PARTY_LIMITS.maxPositionSeconds)
  if (!playback.is_playing) return base
  const updatedAt = new Date(playback.updated_at).getTime()
  if (!Number.isFinite(updatedAt)) return base
  const drift = Math.max(0, (nowMs - updatedAt) / 1000)
  return clamp(Math.round(base + drift), 0, WATCH_PARTY_LIMITS.maxPositionSeconds)
}

export function formatWatchPartyPosition(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const remaining = safe % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
  }
  return `${minutes}:${String(remaining).padStart(2, '0')}`
}
