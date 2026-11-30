import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canControlHostPlayback,
  countHiddenComments,
  deriveHostPosition,
  filterCommentsForProgress,
  generateInviteToken,
  hashInviteToken,
  isWatchPartyHost,
  isValidInviteToken,
  isValidInviteTokenHash,
  validateCapacity,
  validateCommentText,
  validateDisplayName,
  validateMessageText,
  validatePositionSeconds,
  validateTtlMinutes,
  WATCH_PARTY_LIMITS,
} from '../src/lib/watchParty.ts'

const comments = [
  { id: 1, position_seconds: 10 },
  { id: 2, position_seconds: 60 },
  { id: 3, position_seconds: 120 },
]

// ---------------------------------------------------------------------------
// Authorization: host/role comes only from the server-issued room.host_id
// ---------------------------------------------------------------------------

test('authorization: host is derived from room.host_id', () => {
  const room = { host_id: 'host-user' }
  assert.equal(isWatchPartyHost(room, 'host-user'), true)
  assert.equal(canControlHostPlayback(room, 'host-user'), true)
})

test('authorization: a client-supplied role cannot grant host powers', () => {
  const room = { host_id: 'host-user' }
  // Simulate a guest that sends role: 'host' alongside their identity.
  const guest = { userId: 'guest-user', role: 'host' }
  assert.equal(isWatchPartyHost(room, guest.userId), false)
  assert.equal(canControlHostPlayback(room, guest.userId), false)
})

test('authorization: missing room or user never authorizes', () => {
  assert.equal(isWatchPartyHost(null, 'someone'), false)
  assert.equal(isWatchPartyHost({ host_id: 'x' }, null), false)
  assert.equal(canControlHostPlayback(undefined, ''), false)
})

// ---------------------------------------------------------------------------
// Invite validation
// ---------------------------------------------------------------------------

test('invite: generated tokens are valid, high-entropy and unique', () => {
  const tokens = new Set<string>()
  for (let i = 0; i < 50; i += 1) {
    const token = generateInviteToken()
    assert.equal(isValidInviteToken(token), true)
    assert.equal(token.length, 43) // 32 bytes -> 43 base64url chars
    tokens.add(token)
  }
  assert.equal(tokens.size, 50)
})

test('invite: malformed tokens are rejected', () => {
  assert.equal(isValidInviteToken(''), false)
  assert.equal(isValidInviteToken('short'), false)
  assert.equal(isValidInviteToken('a'.repeat(42)), false)
  assert.equal(isValidInviteToken(`${'a'.repeat(42)}+`), false)
  assert.equal(isValidInviteToken('a'.repeat(200)), false)
  assert.equal(isValidInviteToken(null), false)
  assert.equal(isValidInviteToken(12345), false)
})

test('invite: hash is deterministic, 64 hex chars and token-specific', async () => {
  const token = generateInviteToken()
  const first = await hashInviteToken(token)
  const second = await hashInviteToken(token)
  assert.equal(first, second)
  assert.match(first, /^[a-f0-9]{64}$/)
  assert.equal(isValidInviteTokenHash(first), true)

  const other = await hashInviteToken(generateInviteToken())
  assert.notEqual(first, other)
  assert.equal(isValidInviteTokenHash('not-a-hash'), false)
})

// ---------------------------------------------------------------------------
// Spoiler filtering
// ---------------------------------------------------------------------------

test('spoilers: hides notes beyond the viewer progress by default', () => {
  const visible = filterCommentsForProgress(comments, 60, true)
  assert.deepEqual(visible.map((c) => c.id), [1, 2])

  const hidden = countHiddenComments(comments, 60, true)
  assert.equal(hidden, 1)
})

test('spoilers: boundary is inclusive and progress is clamped', () => {
  assert.deepEqual(filterCommentsForProgress(comments, 10, true).map((c) => c.id), [1])
  assert.deepEqual(filterCommentsForProgress(comments, -100, true), [])
  assert.deepEqual(filterCommentsForProgress(comments, Number.NaN, true), [])
})

test('spoilers: turning safe mode off reveals everything', () => {
  const visible = filterCommentsForProgress(comments, 0, false)
  assert.equal(visible.length, 3)
  assert.equal(countHiddenComments(comments, 0, false), 0)
})

// ---------------------------------------------------------------------------
// Message / comment / name validation
// ---------------------------------------------------------------------------

test('messages: rejects empty, whitespace and over-long text', () => {
  assert.deepEqual(validateMessageText('   \n  '), { ok: false, error: 'empty' })
  assert.deepEqual(validateMessageText(123), { ok: false, error: 'empty' })
  assert.deepEqual(
    validateMessageText('a'.repeat(WATCH_PARTY_LIMITS.messageMaxLength + 1)),
    { ok: false, error: 'too_long' }
  )
})

test('messages: collapses whitespace and control characters', () => {
  const result = validateMessageText('  hello\u0000   world  ')
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.value, 'hello world')
})

test('comments: preserves newlines but strips control characters', () => {
  const result = validateCommentText('line one\nline two\u0007\n\n\n\nline three')
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.value.includes('\nline two'), true)
    assert.equal(result.value.includes('\u0007'), false)
    assert.equal(result.value.includes('\n\n\n'), false)
  }
})

test('comments: rejects over-long notes', () => {
  const result = validateCommentText('a'.repeat(WATCH_PARTY_LIMITS.commentMaxLength + 1))
  assert.deepEqual(result, { ok: false, error: 'too_long' })
})

test('display names: trimmed, stripped of controls and bounded', () => {
  const result = validateDisplayName('  A\u0000da  ')
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.value, 'A da')

  const long = validateDisplayName('x'.repeat(100))
  assert.equal(long.ok, true)
  if (long.ok) assert.equal(long.value.length, WATCH_PARTY_LIMITS.displayNameMaxLength)

  assert.deepEqual(validateDisplayName('   '), { ok: false, error: 'invalid_name' })
})

// ---------------------------------------------------------------------------
// Timestamps, capacity, TTL
// ---------------------------------------------------------------------------

test('positions: validates integer seconds into the allowed range', () => {
  assert.deepEqual(validatePositionSeconds(42), { ok: true, value: 42 })
  assert.deepEqual(validatePositionSeconds('42'), { ok: true, value: 42 })
  assert.deepEqual(validatePositionSeconds(12.9), { ok: true, value: 12 })
  assert.deepEqual(validatePositionSeconds(-1), { ok: false, error: 'invalid_position' })
  assert.deepEqual(validatePositionSeconds(WATCH_PARTY_LIMITS.maxPositionSeconds + 1), {
    ok: false,
    error: 'invalid_position',
  })
  assert.deepEqual(validatePositionSeconds(Number.NaN), { ok: false, error: 'invalid_position' })
})

test('capacity and TTL are clamped to safe ranges', () => {
  assert.deepEqual(validateCapacity(1), { ok: false, error: 'invalid_capacity' })
  assert.deepEqual(validateCapacity(51), { ok: false, error: 'invalid_capacity' })
  assert.deepEqual(validateCapacity(8), { ok: true, value: 8 })

  assert.deepEqual(validateTtlMinutes(undefined), {
    ok: true,
    value: WATCH_PARTY_LIMITS.defaultTtlMinutes,
  })
  assert.deepEqual(validateTtlMinutes(5), { ok: false, error: 'invalid_ttl' })
  assert.deepEqual(validateTtlMinutes(2000), { ok: false, error: 'invalid_ttl' })
})

test('host position extrapolates only while playing', () => {
  const updated = new Date('2026-01-01T00:00:00.000Z')
  const now = updated.getTime() + 10_000
  const paused = deriveHostPosition({ position_seconds: 100, is_playing: false, updated_at: updated.toISOString() }, now)
  assert.equal(paused, 100)

  const playing = deriveHostPosition({ position_seconds: 100, is_playing: true, updated_at: updated.toISOString() }, now)
  assert.equal(playing, 110)

  assert.equal(deriveHostPosition(null), 0)
})
