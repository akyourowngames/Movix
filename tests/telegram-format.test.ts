import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CARD_BUTTONS,
  alternatesKeyboard,
  alternatesText,
  captionFor,
  cardKeyboard,
  downloadUrl,
  inlineResultFor,
  notFoundKeyboard,
  notFoundText,
  searchUrl,
  shareUrl,
  truncate,
  watchUrl,
} from '../src/lib/telegram/format.ts'
import type { TelegramTitle } from '../src/lib/telegram/types.ts'

const SITE = 'https://cine-hindi.vercel.app'

const card = (overrides: Partial<TelegramTitle> = {}): TelegramTitle => ({
  id: 864692,
  media_type: 'movie',
  slug: 'pathaan-864692-movie',
  title: 'Pathaan',
  original_title: 'Pathaan',
  transliterated_title: 'Pathaan',
  year: 2023,
  release_date: '2023-01-25',
  poster_path: '/poster.jpg',
  poster_url: 'https://image.tmdb.org/t/p/w1280/poster.jpg',
  overview: 'An Indian spy takes on a mercenary outfit.',
  tagline: 'A man of action.',
  runtime: '2h 28m',
  languages: ['Hindi', 'English'],
  quality: 'HD',
  genres: ['Action', 'Thriller', 'Adventure', 'Drama'],
  genre_ids: [28, 53, 12, 18],
  popularity: 100,
  vote_average: 7.2,
  original_language: 'hi',
  ...overrides,
})

test('card URLs carry the Telegram UTM tags', () => {
  assert.equal(
    watchUrl(SITE, card().slug),
    'https://cine-hindi.vercel.app/watch/pathaan-864692-movie?utm_source=telegram&utm_medium=bot'
  )
  assert.equal(
    downloadUrl(SITE, card().slug),
    'https://cine-hindi.vercel.app/download/pathaan-864692-movie?utm_source=telegram&utm_medium=bot'
  )
  assert.equal(
    shareUrl(SITE, card().slug),
    `https://t.me/share/url?url=${encodeURIComponent(watchUrl(SITE, card().slug))}`
  )
  assert.equal(searchUrl(SITE, 'spider man'), 'https://cine-hindi.vercel.app/search?q=spider%20man')
})

test('caption matches the four-line HTML format and escapes user-facing text', () => {
  const caption = captionFor(card({ title: 'Pathaan & <Co>', tagline: 'A <b>bold</b> line.' }))
  const lines = caption.split('\n')
  assert.equal(lines.length, 4)
  assert.equal(lines[0], '<b>Pathaan &amp; &lt;Co&gt;</b> (2023)')
  assert.equal(lines[1], 'Hindi, English · HD · 2h 28m')
  assert.equal(lines[2], 'A &lt;b&gt;bold&lt;/b&gt; line.')
  assert.equal(lines[3], 'Action, Thriller, Adventure')
})

test('tagline is limited to 120 characters on one line', () => {
  const long = 'word '.repeat(60)
  const caption = captionFor(card({ tagline: long }))
  const taglineLine = caption.split('\n')[2]
  assert.equal(taglineLine.length <= 120, true)
  assert.equal(taglineLine.includes('\n'), false)
  const fallback = captionFor(card({ tagline: '', overview: 'First sentence here. Second sentence follows.' }))
  assert.equal(fallback.split('\n')[2], 'First sentence here.')
})

test('keyboard has exactly two rows with the specified buttons and destinations', () => {
  const keyboard = cardKeyboard(SITE, card())
  assert.equal(keyboard.inline_keyboard.length, 2)
  assert.equal(keyboard.inline_keyboard[0].length, 2)
  assert.equal(keyboard.inline_keyboard[1].length, 2)

  assert.deepEqual(keyboard.inline_keyboard[0][0], {
    text: CARD_BUTTONS.watch,
    url: watchUrl(SITE, card().slug),
  })
  assert.deepEqual(keyboard.inline_keyboard[0][1], {
    text: CARD_BUTTONS.download,
    url: downloadUrl(SITE, card().slug),
  })
  assert.equal(keyboard.inline_keyboard[1][0].text, 'More like this')
  assert.equal(keyboard.inline_keyboard[1][0].callback_data, 'more:Action')
  assert.equal(keyboard.inline_keyboard[1][1].text, 'Share')
  assert.equal(keyboard.inline_keyboard[1][1].url, shareUrl(SITE, card().slug))
})

test('not-found reply and button link to the site search', () => {
  assert.equal(notFoundText('pathaan'), 'Nothing for "pathaan" yet.')
  assert.deepEqual(notFoundKeyboard(SITE, 'pathaan'), {
    inline_keyboard: [
      [{ text: 'Search on the site', url: 'https://cine-hindi.vercel.app/search?q=pathaan' }],
    ],
  })
})

test('alternates are numbered, capped by the caller, and link to watch', () => {
  const items = [
    card({ slug: 'a-1-movie', title: 'Alpha', year: 2020 }),
    card({ slug: 'b-2-movie', title: 'Beta', year: 2021 }),
  ]
  assert.equal(alternatesText(items), 'Closest matches —\n1. Alpha (2020)\n2. Beta (2021)')
  const keyboard = alternatesKeyboard(SITE, items)
  assert.equal(keyboard.inline_keyboard.length, 2)
  assert.equal(keyboard.inline_keyboard[0][0].text, '1. Alpha (2020)')
  assert.equal(keyboard.inline_keyboard[0][0].url, watchUrl(SITE, 'a-1-movie'))
})

test('inline result carries slug id, poster thumb and identical buttons', () => {
  const result = inlineResultFor(SITE, card()) as unknown as Record<string, unknown>
  assert.equal(result.type, 'photo')
  assert.equal(result.id, 'pathaan-864692-movie')
  assert.equal(result.photo_url, card().poster_url)
  assert.equal(result.thumb_url, card().poster_url)
  assert.equal(result.thumbnail_url, card().poster_url)
  assert.equal(result.caption, captionFor(card()))
  assert.equal(result.parse_mode, 'HTML')
  assert.deepEqual(result.reply_markup, cardKeyboard(SITE, card()))
})

test('truncate collapses whitespace and respects the limit', () => {
  assert.equal(truncate('  a   b  ', 120), 'a b')
  assert.equal(truncate('abcdefghij', 5).length <= 5, true)
})
