import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildTitleSlug,
  normalizeQuery,
  parseTitleSlug,
  slugifyTitle,
  transliterateToLatin,
} from '../src/lib/telegram/slug.ts'
import {
  decideSearch,
  normalizeSearchQuery,
  rankCandidates,
  scoreCandidate,
  type RankedCandidate,
  type SearchCandidate,
} from '../src/lib/telegram/match.ts'

const candidate = (overrides: Partial<SearchCandidate> = {}): SearchCandidate => ({
  id: 864692,
  media_type: 'movie',
  slug: 'pathaan-864692-movie',
  title: 'Pathaan',
  original_title: 'Pathaan',
  transliterated_title: 'Pathaan',
  year: 2023,
  popularity: 100,
  ...overrides,
})

test('normalizeQuery: trims, lowercases, strips punctuation and caps at 100 chars', () => {
  assert.equal(normalizeQuery('  Spider-Man: No Way Home!! '), 'spider man no way home')
  assert.equal(normalizeQuery('K.G.F: Chapter 2'), 'k g f chapter 2')
  assert.equal(normalizeQuery('  पठान  '), 'पठान')
  const long = `${'A'.repeat(140)}`
  assert.equal(normalizeQuery(long).length, 100)
  assert.equal(normalizeQuery(long).length <= 100, true)
})

test('transliteration: Hindi titles become searchable Latin', () => {
  assert.equal(transliterateToLatin('पठान'), 'pathaan')
  assert.equal(transliterateToLatin('दंगल'), 'dangal')
  assert.equal(transliterateToLatin('बाहुबली'), 'baahubali')
  assert.equal(transliterateToLatin('वारिस'), 'vaaris')
  assert.equal(transliterateToLatin('Amélie'), 'Amelie')
})

test('slug: builds a deep-link-safe slug and parses it back', () => {
  const slug = buildTitleSlug({
    title: 'पठान',
    originalTitle: 'Pathaan',
    mediaType: 'movie',
    id: 864692,
  })
  assert.equal(slug, 'pathaan-864692-movie')
  assert.deepEqual(parseTitleSlug(slug), { id: 864692, mediaType: 'movie', slug })
  assert.equal(slug.length <= 64, true)

  const longSlug = buildTitleSlug({
    title: 'A Very Long Movie Title That Keeps Going And Going Forever',
    mediaType: 'tv',
    id: 123456789,
  })
  assert.equal(longSlug.length <= 52, true)
  assert.deepEqual(parseTitleSlug(longSlug), {
    id: 123456789,
    mediaType: 'tv',
    slug: longSlug,
  })
})

test('slug: rejects malformed values and falls back to a readable title', () => {
  assert.equal(parseTitleSlug('pathaan'), null)
  assert.equal(parseTitleSlug('pathaan-movie'), null)
  assert.equal(parseTitleSlug('pathaan-0-movie'), null)
  assert.equal(slugifyTitle('!!!'), 'title')
})

test('score: matches against title, original title and transliterated title', () => {
  const exact = scoreCandidate('pathaan', candidate())
  assert.equal(exact, 100)

  const originalTitleMatch = scoreCandidate(
    'dangal',
    candidate({ title: 'दंगल', original_title: 'Dangal' })
  )
  assert.equal(originalTitleMatch, 100)

  const transliteratedMatch = scoreCandidate(
    'dangal',
    candidate({ title: 'दंगल', original_title: 'दंगल', transliterated_title: 'dangal' })
  )
  assert.equal(transliteratedMatch, 100)

  const computedTransliteration = scoreCandidate(
    'dangal',
    candidate({ title: 'दंगल', original_title: 'दंगल', transliterated_title: '' })
  )
  assert.equal(computedTransliteration, 100)

  const typo = scoreCandidate('pathan', candidate())
  assert.equal(typo >= 85, true)
})

test('rank: sorts by score, then popularity, then year', () => {
  const ranked = rankCandidates('pathaan', [
    candidate({ id: 1, title: 'Unrelated', original_title: 'Unrelated', transliterated_title: 'Unrelated', popularity: 999 }),
    candidate({ id: 2, title: 'Pathaan', popularity: 10, year: 2023 }),
    candidate({ id: 3, title: 'Pathaan', popularity: 50, year: 2023 }),
    candidate({ id: 4, title: 'Pathaan', popularity: 50, year: 2024 }),
  ])
  assert.deepEqual(ranked.map((item) => item.id), [4, 3, 2, 1])
  assert.equal(ranked[0].score, 100)
})

test('decideSearch: above 70 sends the top match; 45–70 sends up to 5 alternates; below 45 misses', () => {
  const item = (id: number, score: number): RankedCandidate => ({ ...candidate({ id }), score })

  const top = decideSearch([item(1, 90), item(2, 60), item(3, 50), item(4, 20)])
  assert.equal(top.kind, 'match')
  if (top.kind === 'match') assert.equal(top.item.id, 1)

  const alternates = decideSearch([
    item(1, 70),
    item(2, 65),
    item(3, 55),
    item(4, 50),
    item(5, 46),
    item(6, 45),
    item(7, 44),
    item(8, 10),
  ])
  assert.equal(alternates.kind, 'alternates')
  if (alternates.kind === 'alternates') {
    assert.deepEqual(alternates.items.map((entry) => entry.id), [1, 2, 3, 4, 5])
  }

  const none = decideSearch([item(1, 44.99), item(2, 20)])
  assert.equal(none.kind, 'none')

  assert.equal(decideSearch([]).kind, 'none')
  assert.equal(decideSearch([item(1, 70.01)]).kind, 'match')
})

test('normalizeSearchQuery is the same normalizer used for cache keys', () => {
  assert.equal(normalizeSearchQuery('  PATHAN!! '), 'pathan')
})
