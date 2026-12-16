import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADMIN_ID,
  PATHAAN,
  USER_ID,
  freshBot,
  markupOf,
  messageUpdate,
  mockState,
  resetMock,
  siteCalls,
  tgCalls,
} from './helpers/telegramMock.ts'

beforeEach(() => resetMock())

const plainCard = (id: number, title = 'Pathaan') => ({
  ...PATHAAN,
  id,
  slug: `${title.toLowerCase()}-${id}-movie`,
  title,
})

test('/start: sends the one-line intro and a prompt to type a film name', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/start'))
  const replies = tgCalls('sendMessage')
  assert.equal(replies.length, 1)
  assert.match(replies[0].payload.text, /CineHindi/)
  assert.match(replies[0].payload.text, /Type a film name to search\./)
  assert.equal(siteCalls().length, 0)
})

test('/start {slug}: resolves the deep-link payload and shows the card immediately', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/start pathaan-864692-movie'))

  const titleCall = siteCalls().find((call) => call.url.includes('/api/telegram/title?'))
  assert.ok(titleCall)
  assert.equal(new URL(titleCall.url).searchParams.get('slug'), 'pathaan-864692-movie')

  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo, 'expected sendPhoto')
  assert.equal(photo.payload.chat_id, String(USER_ID))
  assert.equal(photo.payload.parse_mode, 'HTML')
  assert.match(photo.payload.caption, /<b>Pathaan<\/b> \(2023\)\nHindi, English · HD · 2h 28m\nA man of action\.\nAction, Thriller, Adventure/)

  const rows = markupOf(photo).inline_keyboard
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[0], [
    { text: '▶ Watch now', url: 'https://site.test/watch/pathaan-864692-movie?utm_source=telegram&utm_medium=bot' },
    { text: '⬇ Download', url: 'https://site.test/download/pathaan-864692-movie?utm_source=telegram&utm_medium=bot' },
  ])
  assert.equal(rows[1][0].callback_data, 'more:Action')
  assert.equal(
    rows[1][1].url,
    `https://t.me/share/url?url=${encodeURIComponent('https://site.test/watch/pathaan-864692-movie?utm_source=telegram&utm_medium=bot')}`
  )
  assert.equal(tgCalls('sendMessage').length, 0)

  const poster = photo.payload.photo as Uint8Array
  assert.ok(poster && poster.byteLength > 0)
  const bytes = poster instanceof Uint8Array
    ? new Uint8Array(poster.buffer, poster.byteOffset, poster.byteLength)
    : new Uint8Array(await (poster as unknown as Blob).arrayBuffer())
  assert.equal(bytes[0], 0xff)
  assert.equal(bytes[1], 0xd8)
})

test('/start {unknown slug}: replies without calling the site', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/start not-a-slug'))
  assert.equal(siteCalls().length, 0)
  assert.match(tgCalls('sendMessage')[0].payload.text, /couldn't find that title/i)
})

test('text search: normalizes the query, calls the site API with limit=8 and sends the top card', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('  PATHAN!!  ', USER_ID))

  const search = siteCalls().find((call) => call.url.includes('/api/search?'))
  assert.ok(search)
  assert.equal(search.url, 'https://site.test/api/search?q=pathan&limit=8')
  assert.equal(search.headers['x-movix-internal'], 'test-secret')

  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo, 'expected the top match card')
  assert.match(photo.payload.caption, /^<b>Pathaan<\/b> \(2023\)/)
})

test('text search: 45–70 sends "Closest matches —" with up to five numbered alternates', async () => {
  mockState.searchResults = [1, 2, 3, 4, 5, 6].map((id) => plainCard(id))
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('pat'))

  assert.equal(tgCalls('sendPhoto').length, 0)
  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  const lines = reply.payload.text.split('\n')
  assert.equal(lines[0], 'Closest matches —')
  assert.equal(lines.length, 6)
  assert.equal(lines[1], '1. Pathaan (2023)')
  assert.equal(lines[5], '5. Pathaan (2023)')
  const rows = markupOf(reply).inline_keyboard
  assert.equal(rows.length, 5)
  assert.equal(rows[0][0].text, '1. Pathaan (2023)')
  assert.match(rows[0][0].url, /^https:\/\/site\.test\/watch\/pathaan-1-movie\?utm_source=telegram&utm_medium=bot$/)
})

test('text search: below 45 replies "Nothing for … yet." with a site search button', async () => {
  mockState.searchResults = [plainCard(999, 'Completely Different')]
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('zzzzqqqq'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(reply.payload.text, 'Nothing for "zzzzqqqq" yet.')
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [
      [{ text: 'Search on the site', url: 'https://site.test/search?q=zzzzqqqq' }],
    ],
  })
})

test('poster 404: falls back to sendMessage with the same caption and buttons', async () => {
  mockState.imageStatus = 404
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('pathaan'))

  assert.equal(tgCalls('sendPhoto').length, 0)
  const fallback = tgCalls('sendMessage')[0]
  assert.ok(fallback)
  assert.equal(fallback.payload.parse_mode, 'HTML')
  assert.equal(
    fallback.payload.text,
    '<b>Pathaan</b> (2023)\nHindi, English · HD · 2h 28m\nA man of action.\nAction, Thriller, Adventure'
  )
  const rows = markupOf(fallback).inline_keyboard
  assert.equal(rows.length, 2)
  assert.equal(rows[0][0].text, '▶ Watch now')
  assert.equal(rows[1][0].callback_data, 'more:Action')
  assert.equal(rows[1][1].text, 'Share')
})

test('site API failure: replies "Search is briefly down, try the site" with a site button', async () => {
  mockState.searchStatus = 503
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('pathaan'))

  assert.equal(tgCalls('sendPhoto').length, 0)
  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(reply.payload.text, 'Search is briefly down, try the site')
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [[{ text: 'Open CineHindi', url: 'https://site.test' }]],
  })
})

test('/help: explains search, inline mode and links the site', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/help'))
  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(reply.payload.parse_mode, 'HTML')
  assert.match(reply.payload.text, /How to search/)
  assert.match(reply.payload.text, /Inline mode/)
  assert.match(reply.payload.text, /@cinehinid_bot pathaan/)
  assert.match(reply.payload.text, /https:\/\/site\.test/)
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [[{ text: 'Open CineHindi', url: 'https://site.test' }]],
  })
})

test('/random: pulls one title from the trending row and shows its card', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/random'))

  const catalogCall = siteCalls().find((call) => call.url.includes('/api/catalog?'))
  assert.ok(catalogCall)
  assert.equal(catalogCall.url, 'https://site.test/api/catalog?type=all&category=trending&page=1')
  const titleCall = siteCalls().find((call) => call.url.includes('/api/telegram/title?'))
  assert.ok(titleCall)
  assert.equal(new URL(titleCall.url).searchParams.get('media'), 'movie')
  assert.equal(new URL(titleCall.url).searchParams.get('id'), '864692')
  assert.equal(tgCalls('sendPhoto').length, 1)
})

test('unknown commands are not searched', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/nonsense'))
  assert.equal(siteCalls().length, 0)
  assert.match(tgCalls('sendMessage')[0].payload.text, /Unknown command/)
})

test('admin commands: non-admins are rejected; admins get empty stats/missing when Redis is absent', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/stats', USER_ID))
  assert.equal(
    tgCalls('sendMessage').at(-1)?.payload.text,
    'That command is for CineHindi admins only.'
  )

  await bot.handleUpdate(messageUpdate('/missing', USER_ID))
  assert.equal(
    tgCalls('sendMessage').at(-1)?.payload.text,
    'That command is for CineHindi admins only.'
  )

  await bot.handleUpdate(messageUpdate('/stats', ADMIN_ID))
  const statsText = tgCalls('sendMessage').at(-1)?.payload.text || ''
  assert.match(statsText, /Searches today: 0/)
  assert.match(statsText, /Cards sent: 0/)
  assert.match(statsText, /Watch clicks: 0/)
  assert.match(statsText, /Download clicks: 0/)

  await bot.handleUpdate(messageUpdate('/missing', ADMIN_ID))
  assert.equal(
    tgCalls('sendMessage').at(-1)?.payload.text,
    'No zero-result searches in the last 30 days.'
  )
})
