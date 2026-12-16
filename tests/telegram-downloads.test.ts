import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  DUNE_DOWNLOADS,
  USER_ID,
  callbackUpdate,
  freshBot,
  markupOf,
  mockState,
  resetMock,
  siteCalls,
  tgCalls,
} from './helpers/telegramMock.ts'

beforeEach(() => resetMock())

const dunePath = '/api/telegram/downloads?media=movie&id=1170608'

test('Download callback: fetches providers and replies with source options', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('dl:movie:1170608'))

  assert.equal(tgCalls('answerCallbackQuery').length, 1, 'spinner must be answered immediately')
  const downloadCall = siteCalls().find((call) => call.url.includes('/api/telegram/downloads'))
  assert.ok(downloadCall)
  assert.equal(downloadCall.url, `https://site.test${dunePath}`)
  assert.equal(downloadCall.headers['x-movix-internal'], 'test-secret')

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(String(reply.payload.chat_id), String(USER_ID))
  assert.equal(reply.payload.parse_mode, 'HTML')
  assert.equal(reply.payload.text, '<b>Dune: Part Three (2026)</b>\nChoose a download source:')
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [
      [{ text: '⬇ NextDrive · 2 links', callback_data: 'dlp:movie:1170608:nextdrive' }],
      [{ text: '⬇ HDHub4u · 1 link', callback_data: 'dlp:movie:1170608:hubdrive' }],
    ],
  })
})

test('Provider callback: sends direct mirror URL buttons, not a site page link', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('dlp:movie:1170608:nextdrive'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.match(reply.payload.text, /<b>Dune: Part Three \(2026\)<\/b>/)
  assert.match(reply.payload.text, /NextDrive · 2 direct links · Fast file server/)
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [
      [{ text: '1080p · 2.4GB', url: 'https://nexdrive.you/file/dune-1080' }],
      [{ text: '720p · 1.2GB', url: 'https://nexdrive.you/file/dune-720' }],
      [{ text: '⬅ Other sources', callback_data: 'dl:movie:1170608' }],
    ],
  })
  assert.equal(tgCalls('answerCallbackQuery').length, 1)
})

test('Provider callback: unknown provider replies with an expiry hint', async () => {
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('dlp:movie:1170608:removed'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.match(reply.payload.text, /Those download links expired/)
  assert.equal(markupOf(reply), undefined)
})

test('Download callback: no mirrors falls back to a Watch now button', async () => {
  mockState.downloads = { ...DUNE_DOWNLOADS, providers: [] }
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('dl:movie:1170608'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(
    reply.payload.text,
    '<b>Dune: Part Three (2026)</b>\nNo download links yet. Tap ▶ Watch now to stream instead.'
  )
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [
      [
        {
          text: '▶ Watch now',
          url: 'https://site.test/watch/dune-part-three-1170608-movie?utm_source=telegram&utm_medium=bot',
        },
      ],
    ],
  })
})

test('Download callback: provider API failure replies with the site-down message', async () => {
  mockState.downloadStatus = 503
  const bot = await freshBot()
  await bot.handleUpdate(callbackUpdate('dl:movie:1170608'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(reply.payload.text, 'Search is briefly down, try the site')
  assert.deepEqual(markupOf(reply), {
    inline_keyboard: [[{ text: 'Open CineHindi', url: 'https://site.test' }]],
  })
  assert.equal(tgCalls('answerCallbackQuery').length >= 1, true)
})

test('Inline-message provider callback edits the caption into direct mirror links', async () => {
  const bot = await freshBot()
  await bot.handleUpdate({
    update_id: 880001,
    callback_query: {
      id: 'inline-dl-1',
      from: { id: USER_ID, is_bot: false, first_name: 'Tester' },
      chat_instance: 'inline-instance',
      inline_message_id: 'AAAA',
      data: 'dlp:movie:1170608:nextdrive',
    },
  } as any)

  assert.equal(tgCalls('answerCallbackQuery').length, 1)
  assert.equal(tgCalls('sendMessage').length, 0)
  const edit = tgCalls('editMessageCaption')[0]
  assert.ok(edit, 'expected editMessageCaption')
  assert.equal(edit.payload.inline_message_id, 'AAAA')
  assert.match(edit.payload.caption, /NextDrive · 2 direct links/)
  const rows = markupOf(edit).inline_keyboard
  assert.equal(rows[0][0].url, 'https://nexdrive.you/file/dune-1080')
  assert.equal(rows[2][0].callback_data, 'dl:movie:1170608')
})
