import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADMIN_ID,
  USER_ID,
  backgroundTasks,
  callbackUpdate,
  flushBackground,
  freshBot,
  messageUpdate,
  mockState,
  resetMock,
  tgCalls,
} from './helpers/telegramMock.ts'

const REPLY_DELETE_TEST_MS = 250

beforeEach(async () => {
  await flushBackground()
  resetMock()
})

afterEach(async () => {
  await flushBackground()
})

test('search: user message is deleted instantly, bot card after the reply delay', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = messageUpdate('pathaan')
  const userMessageId = update.message.message_id
  await bot.handleUpdate(update)

  const immediate = tgCalls('deleteMessage')
  assert.equal(immediate.length, 1, 'user request deleted before/while handling')
  assert.equal(immediate[0].payload.message_id, userMessageId)
  assert.equal(String(immediate[0].payload.chat_id), String(USER_ID))
  assert.equal(backgroundTasks.length, 1, 'bot card cleanup registered with waitUntil')
  assert.equal(tgCalls('sendPhoto').length, 1)

  await flushBackground()

  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  const deletedIds = deletes.map((call) => call.payload.message_id)
  assert.ok(deletedIds.includes(userMessageId), 'the user query message is deleted')
  assert.equal(deletes[1].payload.message_id !== userMessageId, true, 'bot reply deleted too')
})

test('search: no-result reply is scheduled and user query deleted instantly', async () => {
  mockState.searchResults = [
    {
      ...messageCard(),
      title: 'Completely Different',
      original_title: 'Completely Different',
      transliterated_title: 'Completely Different',
    },
  ]
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = messageUpdate('zzzzqqqq')
  await bot.handleUpdate(update)

  const immediate = tgCalls('deleteMessage')
  assert.equal(immediate.length, 1)
  assert.equal(immediate[0].payload.message_id, update.message.message_id)
  assert.equal(backgroundTasks.length, 1)

  await flushBackground()
  assert.equal(tgCalls('deleteMessage').length, 2)
})

test('/help and admin replies auto-delete in private chats; commands delete instantly', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const helpUpdate = messageUpdate('/help')
  await bot.handleUpdate(helpUpdate)
  const statsUpdate = messageUpdate('/stats', ADMIN_ID)
  await bot.handleUpdate(statsUpdate)

  const instant = tgCalls('deleteMessage')
  assert.equal(instant.length, 2, 'both commands deleted immediately')
  assert.deepEqual(
    instant.map((call) => call.payload.message_id),
    [helpUpdate.message.message_id, statsUpdate.message.message_id]
  )
  assert.equal(backgroundTasks.length, 2, '/help reply + /stats reply')

  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 4)
})

test('/random deletes command instantly and card after the delay', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = messageUpdate('/random')
  await bot.handleUpdate(update)
  assert.equal(tgCalls('deleteMessage').length, 1)
  assert.equal(backgroundTasks.length, 1)
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes[0].payload.message_id, update.message.message_id)
})

test('download menus auto-delete after the delay', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  await bot.handleUpdate(callbackUpdate('dl:movie:1170608'))
  await bot.handleUpdate(callbackUpdate('dlp:movie:1170608:nextdrive'))
  assert.equal(tgCalls('deleteMessage').length, 0)
  assert.equal(backgroundTasks.length, 2)
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(USER_ID)), true)
})

test('site-down fallback: request deletes instantly, failure reply is scheduled', async () => {
  mockState.searchStatus = 503
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = messageUpdate('pathaan')
  await bot.handleUpdate(update)
  assert.equal(tgCalls('deleteMessage').length, 1)
  assert.equal(backgroundTasks.length, 1)
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes[0].payload.message_id, update.message.message_id)
})

test('/push deletes its DM command/reply, but never the channel card', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = messageUpdate('/push pathaan', ADMIN_ID)
  await bot.handleUpdate(update)

  const channelPost = tgCalls('sendPhoto').find((call) => call.payload.chat_id === '@cinehindi_official')
  assert.ok(channelPost, 'channel card was posted')
  const dmReply = tgCalls('sendMessage').find((call) => String(call.payload.chat_id) === String(ADMIN_ID))
  assert.match(dmReply?.payload.text || '', /Pushed <b>Pathaan<\/b> to the channel\./)

  assert.equal(tgCalls('deleteMessage').length, 1, 'admin command deleted instantly')
  assert.equal(backgroundTasks.length, 1, 'DM reply scheduled only')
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
