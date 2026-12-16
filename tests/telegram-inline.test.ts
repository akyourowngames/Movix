import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADMIN_ID,
  PATHAAN,
  callbackUpdate,
  freshBot,
  inlineUpdate,
  markupOf,
  messageUpdate,
  mockState,
  resetMock,
  siteCalls,
  tgCalls,
} from './helpers/telegramMock.ts'

beforeEach(() => resetMock())

const manyPathaans = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...PATHAAN,
    id: index + 1,
    slug: `pathaan-${index + 1}-movie`,
    year: 2000 + index + 1,
  }))

test('inline: returns photo results with per-page next_offset and is_personal=false', async () => {
  mockState.searchResults = manyPathaans(12)
  const bot = await freshBot()

  await bot.handleUpdate(inlineUpdate('  Pathaan!! ', ''))
  const search = siteCalls().find((call) => call.url.includes('/api/search?'))
  assert.ok(search)
  assert.equal(search.url, 'https://site.test/api/search?q=pathaan&limit=20')

  const first = tgCalls('answerInlineQuery')[0]
  assert.ok(first)
  assert.equal(first.payload.is_personal, false)
  assert.equal(first.payload.cache_time, 300)
  assert.equal(first.payload.next_offset, '10')
  assert.equal(first.payload.results.length, 10)

  const top = first.payload.results[0]
  assert.equal(top.type, 'photo')
  assert.equal(top.id, 'pathaan-12-movie')
  assert.equal(top.photo_url, PATHAAN.poster_url)
  assert.equal(top.thumb_url, PATHAAN.poster_url)
  assert.equal(top.thumbnail_url, PATHAAN.poster_url)
  assert.equal(top.parse_mode, 'HTML')
  assert.match(top.caption, /^<b>Pathaan<\/b> \(2012\)/)
  const rows = top.reply_markup.inline_keyboard
  assert.equal(rows.length, 2)
  assert.equal(rows[0][0].text, '▶ Watch now')
  assert.equal(rows[0][0].url, 'https://site.test/watch/pathaan-12-movie?utm_source=telegram&utm_medium=bot')
  assert.equal(rows[1][0].text, 'More like this')

  await bot.handleUpdate(inlineUpdate('pathaan', '10'))
  const second = tgCalls('answerInlineQuery').at(-1)
  assert.ok(second)
  assert.equal(second.payload.results.length, 2)
  assert.equal(second.payload.next_offset, '')
  assert.equal(second.payload.is_personal, false)
})

test('inline: empty query and sub-threshold candidates answer without spinner', async () => {
  const bot = await freshBot()

  await bot.handleUpdate(inlineUpdate('   ', ''))
  const empty = tgCalls('answerInlineQuery').at(-1)
  assert.ok(empty)
  assert.deepEqual(empty.payload.results, [])
  assert.equal(empty.payload.next_offset, '')
  assert.equal(empty.payload.is_personal, false)
  assert.equal(siteCalls().length, 0)

  mockState.searchResults = [{ ...PATHAAN, id: 9, slug: 'other-9-movie', title: 'Zzzzz Qqqqq', original_title: 'Zzzzz Qqqqq', transliterated_title: 'Zzzzz Qqqqq' }]
  await bot.handleUpdate(inlineUpdate('pathaan', ''))
  const none = tgCalls('answerInlineQuery').at(-1)
  assert.ok(none)
  assert.deepEqual(none.payload.results, [])
  assert.equal(none.payload.is_personal, false)
})

test('inline: site API failure answers with a site-down article and site button', async () => {
  mockState.searchStatus = 503
  const bot = await freshBot()
  await bot.handleUpdate(inlineUpdate('pathaan', ''))

  const answer = tgCalls('answerInlineQuery')[0]
  assert.ok(answer)
  assert.equal(answer.payload.is_personal, false)
  assert.equal(answer.payload.cache_time, 0)
  assert.equal(answer.payload.results.length, 1)
  assert.equal(answer.payload.results[0].title, 'Search is briefly down, try the site')
  assert.equal(answer.payload.results[0].reply_markup.inline_keyboard[0][0].url, 'https://site.test')
})

test('callback "More like this" answers the spinner and repeats the search with the primary genre', async () => {
  mockState.searchResolver = (query) =>
    query === 'action'
      ? [{ ...PATHAAN, id: 555, slug: 'action-jackson-555-movie', title: 'Action Jackson', original_title: 'Action Jackson', transliterated_title: 'Action Jackson', genres: ['Action'] }]
      : []
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('more:Action'))

  const callbackAnswer = tgCalls('answerCallbackQuery')[0]
  assert.ok(callbackAnswer, 'callback spinner must always be answered')
  assert.ok(callbackAnswer.payload.callback_query_id)

  const search = siteCalls().find((call) => call.url.includes('/api/search?'))
  assert.ok(search)
  assert.equal(search.url, 'https://site.test/api/search?q=action&limit=8')
  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo)
  assert.match(photo.payload.caption, /<b>Action Jackson<\/b>/)
})

test('callback on an inline message without a chat still answers with guidance', async () => {
  const bot = await freshBot()
  await bot.handleUpdate({
    update_id: 9999,
    callback_query: {
      id: 'inline-cb-1',
      from: { id: 777001, is_bot: false, first_name: 'Tester' },
      chat_instance: 'inline-instance',
      inline_message_id: 'AAAA',
      data: 'more:Action',
    },
  } as any)

  const answer = tgCalls('answerCallbackQuery')[0]
  assert.ok(answer)
  assert.equal(answer.payload.callback_query_id, 'inline-cb-1')
  assert.match(answer.payload.text, /@cinehinid_bot/)
  assert.equal(siteCalls().length, 0)
})

test('unknown callback data is answered and ignored', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('unknown:payload'))
  assert.equal(tgCalls('answerCallbackQuery').length, 1)
  assert.equal(siteCalls().length, 0)
  assert.equal(tgCalls('sendPhoto').length + tgCalls('sendMessage').length, 0)
})

test('/push is admin-only and posts the matched title to the channel', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(messageUpdate('/push pathaan', 777001))
  assert.equal(tgCalls('sendPhoto').length, 0)
  assert.equal(
    tgCalls('sendMessage').at(-1)?.payload.text,
    'That command is for CineHindi admins only.'
  )

  await bot.handleUpdate(messageUpdate('/push pathaan', ADMIN_ID))
  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo)
  assert.equal(photo.payload.chat_id, '@cinehindi_official')
  assert.match(photo.payload.caption, /^<b>Pathaan<\/b> \(2023\)/)
  assert.match(tgCalls('sendMessage').at(-1)?.payload.text || '', /Pushed <b>Pathaan<\/b> to the channel\./)
  const rows = markupOf(photo).inline_keyboard
  assert.equal(rows.length, 2)
})
