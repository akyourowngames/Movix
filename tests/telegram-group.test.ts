import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { shouldSkipGroupText } from '../src/lib/telegram/groupGate.ts'
import {
  GROUP_ID,
  PATHAAN,
  backgroundTasks,
  flushBackground,
  freshBot,
  groupMessageUpdate,
  mockState,
  resetMock,
  siteCalls,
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

test('group gate: allows titles, skips greetings, promos and chatter', () => {
  for (const text of [
    'pathaan',
    'Dune Part Three',
    'Spider-Man: No Way Home',
    'Hi Pathaan',
    'pushpa 2',
    'the lord of the rings the fellowship of the ring',
    'kalki 2898 ad',
    'मिर्ज़ापुर',
  ]) {
    assert.equal(shouldSkipGroupText(text), false, `should search: ${text}`)
  }

  for (const text of [
    'hi',
    'Hello everyone',
    'good morning guys',
    'thanks bro',
    'ok',
    '😂😂😂',
    'kaise ho bhai',
    'https://spam.example/movies',
    'Join my channel for free movies',
    'DM me for promo',
    'Earn money working from home',
    '@someuser hello',
    'Contact +91 98765 43210 for loan offer',
    'Check t.me/spamchannel',
    'this is a long off topic chat message that nobody should ever treat as a movie title query',
  ]) {
    assert.equal(shouldSkipGroupText(text), true, `should skip: ${text}`)
  }
})

test('group: bare movie name searches without any @mention and everything deletes', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = groupMessageUpdate('  Pathaan!!  ')
  await bot.handleUpdate(update)

  const search = siteCalls().find((call) => call.url.includes('/api/search?'))
  assert.ok(search)
  assert.equal(search.url, 'https://site.test/api/search?q=pathaan&limit=8')

  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo, 'group should receive the card')
  assert.equal(String(photo.payload.chat_id), String(GROUP_ID))
  assert.match(photo.payload.caption, /^<b>Pathaan<\/b> \(2023\)/)

  assert.equal(backgroundTasks.length, 2, 'request + bot card')
  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(GROUP_ID)), true)
  assert.ok(deletes.some((call) => call.payload.message_id === update.message.message_id))
})

test('group: greetings, small talk and spam never call the site or reply, and still auto-delete', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const texts = [
    'hi',
    'Hello everyone',
    'thanks bro',
    'good night',
    'Join my channel for free movies',
    'Check https://spam.example',
    'DM me for paid promo',
    'Earn money from home',
    '😂😂',
  ]
  const updates = texts.map((text, index) => groupMessageUpdate(text, { userId: 777100 + index }))
  for (const update of updates) {
    await bot.handleUpdate(update)
  }

  assert.equal(siteCalls().length, 0)
  assert.equal(tgCalls('sendPhoto').length, 0)
  assert.equal(tgCalls('sendMessage').length, 0)
  assert.equal(backgroundTasks.length, texts.length, 'every human message is scheduled for cleanup')

  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, texts.length)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(GROUP_ID)), true)
  const deletedIds = new Set(deletes.map((call) => call.payload.message_id))
  for (const update of updates) assert.ok(deletedIds.has(update.message.message_id))
})

test('group: channel auto-forwards and other bots are left alone; human forwards/commands still expire', async () => {
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  await bot.handleUpdate(groupMessageUpdate('pathaan', { isAutomaticForward: true }))
  await bot.handleUpdate(groupMessageUpdate('pathaan', { fromBot: true }))
  assert.equal(backgroundTasks.length, 0, 'channel auto-posts and bots are never deleted')

  const forward = groupMessageUpdate('pathaan', { forwardOriginType: 'channel' })
  const unknown = groupMessageUpdate('/unknowncommand')
  await bot.handleUpdate(forward)
  await bot.handleUpdate(unknown)
  assert.equal(backgroundTasks.length, 2)

  assert.equal(siteCalls().length, 0)
  assert.equal(tgCalls('sendPhoto').length + tgCalls('sendMessage').length, 0)

  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  const ids = new Set(deletes.map((call) => call.payload.message_id))
  assert.ok(ids.has(forward.message.message_id))
  assert.ok(ids.has(unknown.message.message_id))
})

test('group: no match stays silent but the request message still auto-deletes', async () => {
  mockState.searchResults = [
    {
      ...PATHAAN,
      id: 99,
      slug: 'completely-different-99-movie',
      title: 'Completely Different',
      original_title: 'Completely Different',
      transliterated_title: 'Completely Different',
    },
  ]
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  const update = groupMessageUpdate('zzzzqqqq')
  await bot.handleUpdate(update)

  assert.equal(siteCalls().filter((call) => call.url.includes('/api/search?')).length, 1)
  assert.equal(tgCalls('sendMessage').length, 0)
  assert.equal(tgCalls('sendPhoto').length, 0)
  assert.equal(backgroundTasks.length, 1)

  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 1)
  assert.equal(deletes[0].payload.message_id, update.message.message_id)
})

test('group: close matches still post numbered alternates and auto-delete', async () => {
  mockState.searchResults = [1, 2, 3].map((id) => ({
    ...PATHAAN,
    id,
    slug: `pathaan-${id}-movie`,
  }))
  const bot = await freshBot({ autoDeleteMs: DELETE_TEST_MS })
  await bot.handleUpdate(groupMessageUpdate('pat'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(String(reply.payload.chat_id), String(GROUP_ID))
  assert.match(reply.payload.text, /^Closest matches —\n1\. Pathaan \(2023\)/)
  assert.equal(backgroundTasks.length, 2)
  await flushBackground()
  assert.equal(tgCalls('deleteMessage').length, 2)
})
