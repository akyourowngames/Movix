import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADMIN_ID,
  USER_ID,
  backgroundTasks,
  callbackUpdate,
  flushBackground,
  freshBot,
  markupOf,
  messageUpdate,
  mockState,
  resetMock,
  tgCalls,
} from './helpers/telegramMock.ts'

const DELETE_TEST_MS = 250

beforeEach(async () => {
  await flushBackground()
  resetMock()
})

afterEach(async () => {
  await flushBackground()
})

test('search: schedules deletion of the user request and the bot card after the delay', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = messageUpdate('pathaan')
  const userMessageId = update.message.message_id
  await bot.handleUpdate(update)

  assert.equal(tgCalls('deleteMessage').length, 0, 'nothing is deleted before the delay')
  assert.equal(backgroundTasks.length, 2, 'request + bot card registered with waitUntil')

  await flushBackground()

  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(USER_ID)), true)
  const deletedIds = deletes.map((call) => call.payload.message_id)
  assert.ok(deletedIds.includes(userMessageId), 'the user query message is deleted')
  assert.equal(tgCalls('sendPhoto').length, 1)
})

test('search: no-result reply and user query are also cleaned up', async () => {
  mockState.searchResults = [
    {
      ...messageCard(),
      title: 'Completely Different',
      original_title: 'Completely Different',
      transliterated_title: 'Completely Different',
    },
  ]
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = messageUpdate('zzzzqqqq')
  await bot.handleUpdate(update)
  assert.equal(backgroundTasks.length, 2)
  await flushBackground()

  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.ok(deletes.some((call) => call.payload.message_id === update.message.message_id))
})

test('/help and admin replies also auto-delete in private chats', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const helpUpdate = messageUpdate('/help')
  await bot.handleUpdate(helpUpdate)
  assert.equal(backgroundTasks.length, 2, '/help reply + command')

  const statsUpdate = messageUpdate('/stats', ADMIN_ID)
  await bot.handleUpdate(statsUpdate)
  assert.equal(backgroundTasks.length, 4, 'stats reply + command')

  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 4)
  const ids = deletes.map((call) => call.payload.message_id)
  assert.ok(ids.includes(helpUpdate.message.message_id))
  assert.ok(ids.includes(statsUpdate.message.message_id))
})

test('/random schedules cleanup for the command and card', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = messageUpdate('/random')
  await bot.handleUpdate(update)
  assert.equal(backgroundTasks.length, 2)
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.ok(deletes.some((call) => call.payload.message_id === update.message.message_id))
})

test('download menus auto-delete after the delay', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  await bot.handleUpdate(callbackUpdate('dl:movie:1170608'))
  await bot.handleUpdate(callbackUpdate('dlp:movie:1170608:nextdrive'))
  assert.equal(backgroundTasks.length, 2)
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(USER_ID)), true)
})

test('site-down fallback messages are ephemeral too', async () => {
  mockState.searchStatus = 503
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = messageUpdate('pathaan')
  await bot.handleUpdate(update)
  assert.equal(backgroundTasks.length, 2)
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.ok(deletes.some((call) => call.payload.message_id === update.message.message_id))
})

test('/push deletes its DM command/reply but never the channel card', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = messageUpdate('/push pathaan', ADMIN_ID)
  await bot.handleUpdate(update)

  const channelPost = tgCalls('sendPhoto').find((call) => call.payload.chat_id === '@cinehindi_official')
  assert.ok(channelPost, 'channel card was posted')
  const dmReply = tgCalls('sendMessage').find((call) => String(call.payload.chat_id) === String(ADMIN_ID))
  assert.match(markupOf(dmReply)?.inline_keyboard ? '' : dmReply?.payload.text || '', /Pushed <b>Pathaan<\/b> to the channel\./)

  assert.equal(backgroundTasks.length, 2, 'admin command + DM reply only')
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(ADMIN_ID)), true)
  assert.equal(
    deletes.some((call) => String(call.payload.chat_id) === '@cinehindi_official'),
    false,
    'channel posts are never auto-deleted'
  )
})

function messageCard() {
  return {
    id: 1,
    media_type: 'movie' as const,
    slug: 'x-1-movie',
    title: 'X',
    original_title: 'X',
    transliterated_title: 'X',
    year: 2020,
    release_date: '2020-01-01',
    poster_path: '/p.jpg',
    poster_url: 'https://image.tmdb.org/t/p/w1280/p.jpg',
    overview: 'x',
    tagline: 'x',
    runtime: '1h 40m',
    languages: ['English'],
    quality: 'HD',
    genres: ['Drama'],
    genre_ids: [18],
    popularity: 1,
    vote_average: 5,
    original_language: 'en',
  }
}
