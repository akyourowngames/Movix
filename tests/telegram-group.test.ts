import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { isProtectedGroupMessage, shouldSkipGroupText } from '../src/lib/telegram/groupGate.ts'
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

const REPLY_DELETE_TEST_MS = 250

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

test('protected messages: channel auto-posts, sender_chat, 777000 and bots', () => {
  assert.equal(isProtectedGroupMessage({ is_automatic_forward: true }, { id: 555, is_bot: false }, GROUP_ID), true)
  assert.equal(isProtectedGroupMessage({ sender_chat: { id: -1005610261596 } }, { id: 555, is_bot: false }, GROUP_ID), true)
  assert.equal(isProtectedGroupMessage({}, { id: 777000, is_bot: false }, GROUP_ID), true)
  assert.equal(isProtectedGroupMessage({}, { id: 555, is_bot: true }, GROUP_ID), true)
  assert.equal(isProtectedGroupMessage({}, { id: 555, is_bot: false }, GROUP_ID), false)
  // Anonymous group admins: sender_chat is the group itself, from is GroupAnonymousBot
  assert.equal(
    isProtectedGroupMessage({ sender_chat: { id: GROUP_ID } }, { id: 1087968824, is_bot: true }, GROUP_ID),
    false
  )
})

test('group: bare movie name searches without @mention, deletes request instantly, card in 20s', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = groupMessageUpdate('  Pathaan!!  ')
  await bot.handleUpdate(update)

  const search = siteCalls().find((call) => call.url.includes('/api/search?'))
  assert.ok(search)
  assert.equal(search.url, 'https://site.test/api/search?q=pathaan&limit=8')

  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo, 'group should receive the card')
  assert.equal(String(photo.payload.chat_id), String(GROUP_ID))
  assert.match(photo.payload.caption, /^<b>Pathaan<\/b> \(2023\)/)

  const instant = tgCalls('deleteMessage')
  assert.equal(instant.length, 1, 'request deleted immediately')
  assert.equal(instant[0].payload.message_id, update.message.message_id)
  assert.equal(String(instant[0].payload.chat_id), String(GROUP_ID))
  assert.equal(backgroundTasks.length, 1, 'only the card cleanup is deferred')

  await flushBackground()
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(GROUP_ID)), true)
})

test('group: anonymous admin messages are treated as real requests', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = groupMessageUpdate('pathaan', { anonymousAdmin: true })
  await bot.handleUpdate(update)

  const search = siteCalls().find((call) => call.url.includes('/api/search?'))
  assert.ok(search)
  assert.equal(search.url, 'https://site.test/api/search?q=pathaan&limit=8')
  const photo = tgCalls('sendPhoto')[0]
  assert.ok(photo, 'anonymous admin should get the card')
  assert.equal(String(photo.payload.chat_id), String(GROUP_ID))
  assert.equal(tgCalls('deleteMessage').length, 1, 'anonymous admin request deleted instantly')
  assert.equal(tgCalls('deleteMessage')[0].payload.message_id, update.message.message_id)
  assert.equal(backgroundTasks.length, 1)

  await flushBackground()
  assert.equal(tgCalls('deleteMessage').length, 2)
})

test('group: greetings, small talk and spam are ignored and deleted instantly, no replies', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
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
  assert.equal(backgroundTasks.length, 0)

  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, texts.length, 'every human message deleted instantly')
  assert.equal(deletes.every((call) => String(call.payload.chat_id) === String(GROUP_ID)), true)
  const deletedIds = new Set(deletes.map((call) => call.payload.message_id))
  for (const update of updates) assert.ok(deletedIds.has(update.message.message_id))
})

test('group: channel-origin posts and bots are never searched or deleted', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  await bot.handleUpdate(groupMessageUpdate('welcome to cine ma hindi', { fromId: 777000, senderChat: true }))
  await bot.handleUpdate(groupMessageUpdate('pathaan', { isAutomaticForward: true }))
  await bot.handleUpdate(groupMessageUpdate('pathaan', { fromBot: true }))
  await bot.handleUpdate(groupMessageUpdate('pathaan', { senderChat: true }))

  assert.equal(siteCalls().length, 0)
  assert.equal(tgCalls('deleteMessage').length, 0)
  assert.equal(tgCalls('sendPhoto').length + tgCalls('sendMessage').length, 0)
  assert.equal(backgroundTasks.length, 0)
})

test('group: human channel forwards and unknown commands are not searched but delete instantly', async () => {
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const forward = groupMessageUpdate('pathaan', { forwardOriginType: 'channel' })
  const unknown = groupMessageUpdate('/unknowncommand')
  await bot.handleUpdate(forward)
  await bot.handleUpdate(unknown)

  assert.equal(siteCalls().length, 0)
  assert.equal(tgCalls('sendPhoto').length + tgCalls('sendMessage').length, 0)
  assert.equal(backgroundTasks.length, 0)
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 2)
  const ids = new Set(deletes.map((call) => call.payload.message_id))
  assert.ok(ids.has(forward.message.message_id))
  assert.ok(ids.has(unknown.message.message_id))
})

test('group: no match stays silent, request deleted instantly', async () => {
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
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  const update = groupMessageUpdate('zzzzqqqq')
  await bot.handleUpdate(update)

  assert.equal(siteCalls().filter((call) => call.url.includes('/api/search?')).length, 1)
  assert.equal(tgCalls('sendMessage').length, 0)
  assert.equal(tgCalls('sendPhoto').length, 0)
  assert.equal(backgroundTasks.length, 0)
  const deletes = tgCalls('deleteMessage')
  assert.equal(deletes.length, 1)
  assert.equal(deletes[0].payload.message_id, update.message.message_id)
})

test('group: close matches still post numbered alternates, request instant, reply scheduled', async () => {
  mockState.searchResults = [1, 2, 3].map((id) => ({
    ...PATHAAN,
    id,
    slug: `pathaan-${id}-movie`,
  }))
  const bot = await freshBot({ autoDeleteMs: REPLY_DELETE_TEST_MS })
  await bot.handleUpdate(groupMessageUpdate('pat'))

  const reply = tgCalls('sendMessage')[0]
  assert.ok(reply)
  assert.equal(String(reply.payload.chat_id), String(GROUP_ID))
  assert.match(reply.payload.text, /^Closest matches —\n1\. Pathaan \(2023\)/)
  assert.equal(tgCalls('deleteMessage').length, 1)
  assert.equal(backgroundTasks.length, 1)
  await flushBackground()
  assert.equal(tgCalls('deleteMessage').length, 2)
})
