import test from 'node:test'
import assert from 'node:assert/strict'

import {
  accrueCredit,
  addDaysToDayKey,
  clampLeaderboardLimit,
  isCompletionReached,
  isValidScope,
  isUuid,
  istDayKey,
  istWeekStartUtc,
  levelForXp,
  levelProgress,
  levelTier,
  levelTitle,
  nextLevelXp,
  nextXpChunks,
  parseEndBody,
  parseHeartbeatBody,
  parseSessionStartBody,
  sanitizeRuntimeSeconds,
  streakAfterWatchDay,
  xpForLevel,
  xpFromCreditedSeconds,
} from '../src/lib/gamification.ts'

// ---------------------------------------------------------------------------
// Level curve
// ---------------------------------------------------------------------------

test('levels: floor(sqrt(xp/60)) + 1 boundaries', () => {
  assert.equal(levelForXp(0), 1)
  assert.equal(levelForXp(59), 1)
  assert.equal(levelForXp(60), 2)
  assert.equal(levelForXp(239), 2)
  assert.equal(levelForXp(240), 3)
  assert.equal(levelForXp(960), 5)
  assert.equal(levelForXp(-50), 1)
})

test('levels: cumulative thresholds and monotonicity', () => {
  assert.equal(xpForLevel(1), 0)
  assert.equal(xpForLevel(2), 60)
  assert.equal(xpForLevel(3), 240)
  assert.equal(xpForLevel(5), 960)
  for (let xp = 0; xp < 2000; xp += 7) {
    assert.ok(levelProgress(xp) >= 0 && levelProgress(xp) < 1)
  }
  assert.equal(nextLevelXp(0), 60)
  assert.equal(nextLevelXp(60), 240)
})

test('levels: titles and tiers are cosmetic and monotonic', () => {
  assert.deepEqual(levelTitle(1), { en: 'Movie Buff', hi: 'मूवी बफ़' })
  assert.deepEqual(levelTitle(9), { en: 'Cinephile', hi: 'सिनेफाइल' })
  assert.deepEqual(levelTitle(200), { en: 'Prism Star', hi: 'प्रिज़्म स्टार' })
  assert.equal(levelTier(1), 'bronze')
  assert.equal(levelTier(5), 'silver')
  assert.equal(levelTier(10), 'gold')
  assert.equal(levelTier(20), 'crimson')
  assert.equal(levelTier(50), 'prism')
})

// ---------------------------------------------------------------------------
// Accrual
// ---------------------------------------------------------------------------

test('accrual: a normal 30s beat credits 30 seconds', () => {
  const result = accrueCredit({
    wallDeltaSeconds: 30,
    positionDeltaSeconds: 30,
    creditedSeconds: 0,
    runtimeSeconds: 600,
    elapsedSinceStartSeconds: 30,
    remainingDailySeconds: 28800,
    presence: false,
  })
  assert.deepEqual(result, { credit: 30, reason: 'credited' })
})

test('accrual: seeking forward cannot beat wall clock', () => {
  const result = accrueCredit({
    wallDeltaSeconds: 30,
    positionDeltaSeconds: 3600,
    creditedSeconds: 0,
    runtimeSeconds: 7200,
    elapsedSinceStartSeconds: 30,
    remainingDailySeconds: 28800,
    presence: false,
  })
  assert.equal(result.credit, 30)
})

test('accrual: paused playback earns nothing', () => {
  const result = accrueCredit({
    wallDeltaSeconds: 30,
    positionDeltaSeconds: 0,
    creditedSeconds: 120,
    runtimeSeconds: 600,
    elapsedSinceStartSeconds: 150,
    remainingDailySeconds: 28000,
    presence: false,
  })
  assert.deepEqual(result, { credit: 0, reason: 'capped' })
})

test('accrual: rewinding is ignored', () => {
  const result = accrueCredit({
    wallDeltaSeconds: 30,
    positionDeltaSeconds: -20,
    creditedSeconds: 120,
    runtimeSeconds: 600,
    elapsedSinceStartSeconds: 150,
    remainingDailySeconds: 28000,
    presence: false,
  })
  assert.deepEqual(result, { credit: 0, reason: 'regressed' })
})

test('accrual: sub-8s beats are rejected as too soon', () => {
  const result = accrueCredit({
    wallDeltaSeconds: 5,
    positionDeltaSeconds: 5,
    creditedSeconds: 0,
    runtimeSeconds: 600,
    elapsedSinceStartSeconds: 5,
    remainingDailySeconds: 28800,
    presence: false,
  })
  assert.deepEqual(result, { credit: 0, reason: 'too_soon' })
})

test('accrual: runtime and daily caps clamp credit', () => {
  const runtimeCapped = accrueCredit({
    wallDeltaSeconds: 120,
    positionDeltaSeconds: 120,
    creditedSeconds: 570,
    runtimeSeconds: 600,
    elapsedSinceStartSeconds: 700,
    remainingDailySeconds: 28800,
    presence: false,
  })
  assert.equal(runtimeCapped.credit, 30)

  const dailyCapped = accrueCredit({
    wallDeltaSeconds: 120,
    positionDeltaSeconds: 120,
    creditedSeconds: 100,
    runtimeSeconds: 7200,
    elapsedSinceStartSeconds: 220,
    remainingDailySeconds: 10,
    presence: false,
  })
  assert.equal(dailyCapped.credit, 10)
})

test('accrual: presence sessions cap at 60s/beat and remaining presence budget', () => {
  const normal = accrueCredit({
    wallDeltaSeconds: 60,
    positionDeltaSeconds: 0,
    creditedSeconds: 0,
    runtimeSeconds: 7200,
    elapsedSinceStartSeconds: 60,
    remainingDailySeconds: 3600,
    presence: true,
  })
  assert.equal(normal.credit, 60)

  const exhausted = accrueCredit({
    wallDeltaSeconds: 60,
    positionDeltaSeconds: 0,
    creditedSeconds: 3600,
    runtimeSeconds: 7200,
    elapsedSinceStartSeconds: 3700,
    remainingDailySeconds: 0,
    presence: true,
  })
  assert.equal(exhausted.credit, 0)
})

test('xp chunks: floor at 120s and respect already-awarded', () => {
  assert.equal(nextXpChunks(119, 0), 0)
  assert.equal(nextXpChunks(120, 0), 1)
  assert.equal(nextXpChunks(239, 0), 1)
  assert.equal(nextXpChunks(250, 2), 0)
  assert.equal(nextXpChunks(500, 1, 600), 0)
})

test('completion: requires ceil(runtime * 0.9)', () => {
  assert.equal(isCompletionReached(5399, 6000), false)
  assert.equal(isCompletionReached(5400, 6000), true)
  assert.equal(isCompletionReached(89, 100), false)
  assert.equal(isCompletionReached(90, 100), true)
})

// ---------------------------------------------------------------------------
// IST date / streak math
// ---------------------------------------------------------------------------

test('IST day key rolls over at 18:30 UTC', () => {
  assert.equal(istDayKey(new Date('2026-12-01T18:29:59Z')), '2026-12-01')
  assert.equal(istDayKey(new Date('2026-12-01T18:30:00Z')), '2026-12-02')
  assert.equal(istDayKey(new Date('2026-12-01T19:00:00Z')), '2026-12-02')
})

test('IST week starts Monday 00:00 IST', () => {
  // Wednesday 2026-12-02 10:00 IST -> Monday 2026-11-30 00:00 IST = 18:30 UTC Nov 29
  const start = istWeekStartUtc(new Date('2026-12-02T04:30:00Z'))
  assert.equal(start.toISOString(), '2026-11-29T18:30:00.000Z')
})

test('streak: first day, same day, consecutive, and gap reset', () => {
  const first = streakAfterWatchDay({ currentStreak: 0, longestStreak: 0, lastWatchDate: null }, '2026-12-01')
  assert.deepEqual(first, {
    state: { currentStreak: 1, longestStreak: 1, lastWatchDate: '2026-12-01' },
    incremented: true,
  })

  const sameDay = streakAfterWatchDay(first.state, '2026-12-01')
  assert.equal(sameDay.incremented, false)
  assert.equal(sameDay.state.currentStreak, 1)

  const nextDay = streakAfterWatchDay(first.state, '2026-12-02')
  assert.equal(nextDay.state.currentStreak, 2)
  assert.equal(nextDay.state.longestStreak, 2)

  const afterGap = streakAfterWatchDay(nextDay.state, '2026-12-05')
  assert.equal(afterGap.state.currentStreak, 1)
  assert.equal(afterGap.state.longestStreak, 2)
})

test('day key arithmetic crosses month boundaries', () => {
  assert.equal(addDaysToDayKey('2026-12-01', -1), '2026-11-30')
  assert.equal(addDaysToDayKey('2026-12-31', 1), '2027-01-01')
})

// ---------------------------------------------------------------------------
// Validators
// ---------------------------------------------------------------------------

test('session start parser accepts movies and episodes', () => {
  const movie = parseSessionStartBody({
    media_type: 'movie',
    tmdb_id: 550,
    title: '  Fight Club  ',
    server: 'aniwaves',
  })
  assert.ok(movie.ok)
  assert.equal(movie.value.mediaType, 'movie')
  assert.equal(movie.value.title, 'Fight Club')
  assert.equal(movie.value.verification, 'hls')

  const episode = parseSessionStartBody({
    media_type: 'tv',
    tmdb_id: 1399,
    season: 1,
    episode: 2,
    verification: 'iframe_presence',
  })
  assert.ok(episode.ok)
  assert.equal(episode.value.season, 1)
  assert.equal(episode.value.verification, 'iframe_presence')
})

test('session start parser rejects bad payloads', () => {
  assert.equal(parseSessionStartBody(null).ok, false)
  assert.equal(parseSessionStartBody({ media_type: 'anime', tmdb_id: 1 }).ok, false)
  assert.equal(parseSessionStartBody({ media_type: 'movie', tmdb_id: 0 }).ok, false)
  assert.equal(parseSessionStartBody({ media_type: 'movie', tmdb_id: 1.5 }).ok, false)
  assert.equal(parseSessionStartBody({ media_type: 'tv', tmdb_id: 1, season: 0, episode: 1 }).ok, false)
  assert.equal(
    parseSessionStartBody({ media_type: 'movie', tmdb_id: 1, verification: 'trust-me' }).ok,
    false
  )
})

test('heartbeat parser validates uuid and position', () => {
  const valid = parseHeartbeatBody({
    session_id: '123e4567-e89b-12d3-a456-426614174000',
    position_seconds: 42.5,
  })
  assert.ok(valid.ok)
  assert.equal(valid.value.positionSeconds, 42.5)

  assert.equal(parseHeartbeatBody({ session_id: 'nope', position_seconds: 1 }).ok, false)
  assert.equal(parseHeartbeatBody({ session_id: valid.ok ? valid.value.sessionId : '', position_seconds: -1 }).ok, false)
  assert.equal(parseHeartbeatBody({ session_id: valid.ok ? valid.value.sessionId : '', position_seconds: NaN }).ok, false)
  assert.equal(parseHeartbeatBody({ session_id: valid.ok ? valid.value.sessionId : '', position_seconds: 90000 }).ok, false)
})

test('end parser normalizes unknown reasons to user', () => {
  const parsed = parseEndBody({
    session_id: '123e4567-e89b-12d3-a456-426614174000',
    reason: 'aliens',
  })
  assert.ok(parsed.ok)
  assert.equal(parsed.value.reason, 'user')
})

test('runtime sanitizer clamps and falls back', () => {
  assert.equal(sanitizeRuntimeSeconds(0), 120)
  assert.equal(sanitizeRuntimeSeconds(99_999), 14400)
  assert.equal(sanitizeRuntimeSeconds(null), 5400)
  assert.equal(sanitizeRuntimeSeconds(null, 1800), 1800)
})

test('leaderboard helpers', () => {
  assert.equal(clampLeaderboardLimit(undefined), 50)
  assert.equal(clampLeaderboardLimit(0), 1)
  assert.equal(clampLeaderboardLimit(500), 100)
  assert.equal(isValidScope('weekly'), true)
  assert.equal(isValidScope('all'), true)
  assert.equal(isValidScope('monthly'), false)
  assert.equal(isUuid('123e4567-e89b-12d3-a456-426614174000'), true)
  assert.equal(isUuid('123'), false)
})

// Helper alias kept local to the test to document the XP formula at the boundary.
test('xp from seconds alias behaves like the ledger', () => {
  assert.equal(xpFromCreditedSeconds(119), 0)
  assert.equal(xpFromCreditedSeconds(120), 1)
  assert.equal(xpFromCreditedSeconds(239), 1)
  assert.equal(xpFromCreditedSeconds(600, 600), 1)
})
