import './helpers/telegramEnv.ts'
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  DUNE_DOWNLOADS,
  PATHAAN,
  SITE,
  freshBot,
  mockState,
  resetMock,
  tgCalls,
} from './helpers/telegramMock.ts'
import {
  deliverReleaseCard,
} from '../src/lib/telegram/deliver.ts'
import {
  releaseCaptionFor,
  releaseKeyboard,
  releaseSpecsFromDownloads,
} from '../src/lib/telegram/format.ts'
import {
  MAX_RELEASES_PER_DAY,
  isIndiaRelevant,
  pushReleaseDayToChannel,
  rankReleaseCandidates,
  type ReleaseCandidate,
  type ReleaseDeps,
} from '../src/lib/telegram/releases.ts'
import type { DownloadPayload, TelegramTitle } from '../src/lib/telegram/types.ts'

beforeEach(() => resetMock())

const cardFor = (id: number): TelegramTitle => ({
  ...PATHAAN,
  id,
  slug: `film-${id}-movie`,
  title: `Film ${id}`,
})

const payloadFor = (id: number): DownloadPayload => ({
  ...DUNE_DOWNLOADS,
  title: { ...DUNE_DOWNLOADS.title, id, title: `Film ${id}` },
})

const candidate = (id: number, overrides: Partial<ReleaseCandidate> = {}): ReleaseCandidate => ({
  id,
  media_type: 'movie',
  title: `Film ${id}`,
  popularity: 50,
  original_language: 'hi',
  ...overrides,
})

interface DepCalls {
  claims: string[]
  released: string[]
  posted: string[]
  bumped: string[]
  delivered: string[]
}

const makeDeps = (
  candidates: ReleaseCandidate[],
  overrides: Partial<ReleaseDeps> & { calls?: DepCalls; payloadFor?: (card: TelegramTitle) => DownloadPayload } = {}
): { deps: Partial<ReleaseDeps>; calls: DepCalls } => {
  const calls: DepCalls = overrides.calls ?? { claims: [], released: [], posted: [], bumped: [], delivered: [] }
  const deps: Partial<ReleaseDeps> = {
    discoverMovies: async () => candidates.filter((item) => item.media_type === 'movie'),
    discoverTV: async () => candidates.filter((item) => item.media_type === 'tv'),
    resolveCard: async (_mediaType, id) => cardFor(id),
    fetchDownloads: async (mediaType, id) => (overrides.payloadFor ? overrides.payloadFor(cardFor(id)) : payloadFor(id)),
    recentSlugs: async () => new Set(),
    claim: async (slug) => {
      calls.claims.push(slug)
      return true
    },
    releaseClaim: async (slug) => {
      calls.released.push(slug)
    },
    dayCount: async () => 0,
    bumpDayCount: async (day) => {
      calls.bumped.push(day)
    },
    markPosted: async (slug) => {
      calls.posted.push(slug)
    },
    deliver: async (_api, _channelId, _site, card) => {
      calls.delivered.push(card.slug)
      return { mode: 'photo', messageId: 1 }
    },
    ...overrides,
  }
  return { deps, calls }
}

test('rankReleaseCandidates filters irrelevant titles and caps at 5', () => {
  assert.equal(isIndiaRelevant(candidate(1, { original_language: 'te', popularity: 0 })), true)
  assert.equal(isIndiaRelevant(candidate(2, { original_language: 'fr', popularity: 5 })), false)
  assert.equal(isIndiaRelevant(candidate(3, { original_language: 'en', popularity: 25 })), true)

  const movies = Array.from({ length: 7 }, (_, index) =>
    candidate(index + 1, { popularity: 100 - index })
  )
  const shows = [candidate(50, { media_type: 'tv', popularity: 200 })]
  const ranked = rankReleaseCandidates(movies, shows)
  assert.equal(ranked.length, 5)
  assert.equal(ranked[0].id, 50)
  assert.equal(ranked[0].media_type, 'tv')
  assert.equal(ranked[1].id, 1)
})

test('release caption, specs and URL-only keyboard', () => {
  const specs = releaseSpecsFromDownloads(DUNE_DOWNLOADS)
  assert.deepEqual(specs.slice(0, 2), ['1080p · 2.4GB', '1080p · 2.1GB'])
  assert.ok(specs.includes('720p · 1.2GB'))

  const caption = releaseCaptionFor(PATHAAN, specs)
  assert.match(caption, /^<b>Pathaan<\/b> \(2023\) · Out today/)
  assert.match(caption, /Hindi, English · 2h 28m · Action, Thriller, Adventure/)
  assert.match(caption, /A man of action\./)
  assert.match(caption, /Available: 1080p · 2\.4GB/)

  const keyboard = releaseKeyboard(SITE, PATHAAN)
  assert.equal(keyboard.inline_keyboard.length, 2)
  const buttons = keyboard.inline_keyboard.flat()
  assert.equal(buttons.length, 3)
  for (const button of buttons) {
    assert.ok('url' in button && button.url)
    assert.equal('callback_data' in button, false)
  }
  assert.match(buttons[0].url!, /\/watch\/pathaan-864692-movie\?utm_source=telegram&utm_medium=bot/)
  assert.match(buttons[1].url!, /\/download\/pathaan-864692-movie\?utm_source=telegram&utm_medium=bot/)
})

test('dry-run previews candidates without claiming, posting or calling Telegram', async () => {
  const { deps, calls } = makeDeps([candidate(10), candidate(11, { popularity: 40 })])
  let deliverCalled = false
  deps.deliver = async () => {
    deliverCalled = true
    throw new Error('should not deliver')
  }
  const result = await pushReleaseDayToChannel(null, {
    date: '2026-12-18',
    dryRun: true,
    deps,
  })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.dryRun, true)
  assert.equal(result.previews.length, 2)
  assert.deepEqual(result.posted, [])
  assert.match(result.previews[0].caption, /Out today/)
  assert.equal(deliverCalled, false)
  assert.deepEqual(calls.claims, [])
  assert.deepEqual(calls.posted, [])
  assert.deepEqual(calls.bumped, [])
})

test('daily cap skips all work when two release posts already went out', async () => {
  const { deps, calls } = makeDeps([candidate(10)], {
    dayCount: async () => MAX_RELEASES_PER_DAY,
  })
  const result = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.reason, 'daily_cap')
  assert.equal(result.posted.length, 0)
  assert.deepEqual(calls.delivered, [])
})

test('caps posts at two per run even when more candidates match', async () => {
  const { deps, calls } = makeDeps([candidate(10), candidate(11), candidate(12)])
  const result = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.posted.length, 2)
  assert.equal(calls.delivered.length, 2)
  assert.ok(result.skipped.some((entry) => entry.reason === 'daily_cap'))
})

test('skips recently posted titles by slug or parsed id/media type', async () => {
  const bySlugDeps = makeDeps([candidate(10)])
  bySlugDeps.deps.recentSlugs = async () => new Set(['film-10-movie'])
  const bySlug = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps: bySlugDeps.deps })
  assert.equal(bySlug.ok, true)
  if (bySlug.ok) {
    assert.equal(bySlug.posted.length, 0)
    assert.equal(bySlug.skipped[0].reason, 'recently_posted')
  }

  const parsed = makeDeps([candidate(10)])
  parsed.deps.recentSlugs = async () => new Set(['other-title-10-movie'])
  const byParsed = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps: parsed.deps })
  assert.equal(byParsed.ok, true)
  if (byParsed.ok) assert.equal(byParsed.skipped[0].reason, 'recently_posted')
  assert.equal(bySlugDeps.calls.delivered.length + parsed.calls.delivered.length, 0)
})

test('skips titles without download mirrors', async () => {
  const { deps, calls } = makeDeps([candidate(10)], {
    payloadFor: () => ({ title: DUNE_DOWNLOADS.title, providers: [] }),
  })
  const result = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps })
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.skipped[0].reason, 'no_mirrors')
  assert.deepEqual(calls.claims, [])
})

test('skips claimed candidates from concurrent cron runs', async () => {
  const { deps, calls } = makeDeps([candidate(10)], {
    claim: async () => false,
  })
  const result = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps })
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.skipped[0].reason, 'claim_busy')
  assert.deepEqual(calls.delivered, [])
})

test('delivery failure releases the claim without marking posted or bumping cap', async () => {
  const { deps, calls } = makeDeps([candidate(10)])
  deps.deliver = async () => {
    throw new Error('telegram down')
  }
  const result = await pushReleaseDayToChannel(null, { date: '2026-12-18', deps })
  assert.equal(result.ok, false)
  if (!result.ok) assert.equal(result.reason, 'channel_unavailable')
  assert.deepEqual(calls.claims, ['film-10-movie'])
  assert.deepEqual(calls.released, ['film-10-movie'])
  assert.deepEqual(calls.posted, [])
  assert.deepEqual(calls.bumped, [])
})

test('deliverReleaseCard falls back to text when the poster is unavailable', async () => {
  mockState.imageStatus = 404
  const bot = await freshBot()
  const result = await deliverReleaseCard(bot.api, '@cinehindi_official', SITE, PATHAAN, DUNE_DOWNLOADS)
  assert.equal(result.mode, 'text')
  const sent = tgCalls('sendMessage').at(-1)
  assert.ok(sent)
  assert.equal(sent.payload.chat_id, '@cinehindi_official')
  assert.match(sent.payload.text, /Out today/)
  assert.equal(sent.payload.reply_markup.inline_keyboard.length, 2)
})

test('releases route rejects unauthorized calls and invalid dates', async () => {
  const { GET } = await import('../src/app/api/telegram/releases/route.ts')
  const unauthorized = await GET(new Request('http://localhost/api/telegram/releases'))
  assert.equal(unauthorized.status, 401)

  const badDate = await GET(
    new Request('http://localhost/api/telegram/releases?date=nope', {
      headers: { authorization: 'Bearer cron-secret' },
    })
  )
  assert.equal(badDate.status, 400)
})
