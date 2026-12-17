import './telegramEnv.ts'
import sharp from 'sharp'
import type { DownloadPayload, TelegramTitle } from '../../src/lib/telegram/types.ts'

export const SITE = 'https://site.test'
export const ADMIN_ID = 9291261808
export const USER_ID = 777001
export const GROUP_ID = -1005717215865

export const PATHAAN: TelegramTitle = {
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
  genres: ['Action', 'Thriller', 'Adventure'],
  genre_ids: [28, 53, 12],
  popularity: 100,
  vote_average: 7.2,
  original_language: 'hi',
}

export interface CapturedCall {
  url: string
  method: string
  headers: Record<string, string>
  payload: Record<string, any>
}

export const DUNE_DOWNLOADS: DownloadPayload = {
  title: {
    id: 1170608,
    media_type: 'movie',
    slug: 'dune-part-three-1170608-movie',
    title: 'Dune: Part Three',
    year: 2026,
  },
  providers: [
    {
      id: 'nextdrive',
      name: 'NextDrive',
      note: 'Fast file server',
      total: 2,
      mirrors: [
        { quality: '1080p', sizeText: '2.4GB', url: 'https://nexdrive.you/file/dune-1080' },
        { quality: '720p', sizeText: '1.2GB', url: 'https://nexdrive.you/file/dune-720' },
      ],
    },
    {
      id: 'hubdrive',
      name: 'HDHub4u',
      note: 'HubDrive · 10Gbps multi-backend',
      total: 1,
      mirrors: [
        { quality: '1080p', sizeText: '2.1GB', url: 'https://hubdrive.blog/file/dune-1080' },
      ],
    },
  ],
}

export const mockState = {
  searchStatus: 200,
  searchResults: [PATHAAN] as TelegramTitle[],
  searchResolver: null as null | ((query: string) => TelegramTitle[]),
  titleCard: PATHAAN as TelegramTitle,
  imageStatus: 200,
  trending: [{ id: 864692, title: 'Pathaan', media_type: 'movie', poster_path: '/poster.jpg' }],
  downloadStatus: 200,
  downloads: DUNE_DOWNLOADS as DownloadPayload,
}

export let calls: CapturedCall[] = []
export const backgroundTasks: Promise<unknown>[] = []

export const flushBackground = async () => {
  while (backgroundTasks.length > 0) {
    const tasks = backgroundTasks.splice(0)
    await Promise.allSettled(tasks)
  }
}

export const resetMock = () => {
  calls = []
  backgroundTasks.splice(0)
  mockState.searchStatus = 200
  mockState.searchResults = [PATHAAN]
  mockState.searchResolver = null
  mockState.titleCard = PATHAAN
  mockState.imageStatus = 200
  mockState.trending = [{ id: 864692, title: 'Pathaan', media_type: 'movie', poster_path: '/poster.jpg' }]
  mockState.downloadStatus = 200
  mockState.downloads = DUNE_DOWNLOADS
}

export const jsonResponse = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const normalizeHeaders = (headers: any): Record<string, string> => {
  const result: Record<string, string> = {}
  if (!headers) return result
  if (typeof headers.forEach === 'function' && !Array.isArray(headers)) {
    headers.forEach((value: string, key: string) => {
      result[String(key).toLowerCase()] = String(value)
    })
    return result
  }
  for (const [key, value] of Object.entries(headers)) {
    result[key.toLowerCase()] = String(value)
  }
  return result
}

const decodeBody = (body: any): Record<string, any> => {
  if (!body) return {}
  if (typeof body === 'string') {
    try {
      return JSON.parse(body)
    } catch {
      return { raw: body }
    }
  }
  if (typeof body.entries === 'function') {
    const decoded: Record<string, any> = {}
    for (const [key, value] of body.entries()) decoded[key] = value
    return decoded
  }
  if (typeof body.get === 'function') {
    const decoded: Record<string, any> = {}
    for (const key of ['chat_id', 'photo', 'caption', 'parse_mode', 'reply_markup', 'text']) {
      const value = body.get(key)
      if (value !== undefined && value !== null) decoded[key] = value
    }
    return decoded
  }
  return body
}

const decodeMultipart = (buffer: Buffer, boundary: string): Record<string, any> => {
  const result: Record<string, any> = {}
  if (!boundary) return result
  const marker = Buffer.from(`--${boundary}`)
  let cursor = buffer.indexOf(marker)
  while (cursor !== -1) {
    let partStart = cursor + marker.length
    if (buffer.subarray(partStart, partStart + 2).toString() === '--') break
    if (buffer.subarray(partStart, partStart + 2).toString() === '\r\n') partStart += 2
    const next = buffer.indexOf(marker, partStart)
    if (next === -1) break
    let part = buffer.subarray(partStart, next)
    if (part.subarray(part.length - 2).toString() === '\r\n') part = part.subarray(0, part.length - 2)
    const headerEnd = part.indexOf('\r\n\r\n')
    if (headerEnd !== -1) {
      const headerText = part.subarray(0, headerEnd).toString('utf8')
      const body = part.subarray(headerEnd + 4)
      const name = headerText.match(/name="([^"]+)"/)?.[1]
      if (name) {
        result[name] = /filename=/.test(headerText) ? Buffer.from(body) : body.toString('utf8')
      }
    }
    cursor = next
  }
  // grammY uploads files as attach://<random-name>; resolve the reference.
  for (const [key, value] of Object.entries(result)) {
    if (typeof value === 'string' && value.startsWith('attach://')) {
      const attachment = value.slice('attach://'.length)
      if (Buffer.isBuffer(result[attachment])) {
        result[key] = result[attachment]
        delete result[attachment]
      }
    }
  }
  return result
}

let cachedPoster: Buffer | null = null
const getPoster = async (): Promise<Buffer> => {
  if (!cachedPoster) {
    cachedPoster = await sharp({
      create: { width: 900, height: 1350, channels: 3, background: '#223344' },
    }).jpeg().toBuffer()
  }
  return cachedPoster
}

let messageId = 1

const handleTelegram = async (url: string, payload: Record<string, any>): Promise<Response> => {
  const method = new URL(url).pathname.split('/').filter(Boolean).pop() || ''
  if (method === 'getMe') {
    return jsonResponse({
      ok: true,
      result: {
        id: 9266285955,
        is_bot: true,
        first_name: 'cinehindi',
        username: 'cinehinid_bot',
        can_join_groups: true,
        can_read_all_group_messages: false,
        supports_inline_queries: true,
      },
    })
  }
  if (method === 'sendMessage' || method === 'sendPhoto') {
    const chatId = Number(payload.chat_id) || 1
    return jsonResponse({
      ok: true,
      result: {
        message_id: messageId++,
        date: Math.floor(Date.now() / 1000),
        chat: { id: chatId, type: 'private' },
        text: 'ok',
      },
    })
  }
  return jsonResponse({ ok: true, result: true })
}

const handleSite = async (url: URL): Promise<Response> => {
  const path = url.pathname
  if (path === '/api/search') {
    if (mockState.searchStatus !== 200) {
      return jsonResponse({ results: [], error: 'search_unavailable' }, mockState.searchStatus)
    }
    const query = url.searchParams.get('q') || ''
    const results = mockState.searchResolver
      ? mockState.searchResolver(query)
      : mockState.searchResults
    return jsonResponse({ results })
  }
  if (path === '/api/telegram/title') {
    const card = mockState.titleCard
    const slug = url.searchParams.get('slug')
    const media = url.searchParams.get('media')
    const id = Number(url.searchParams.get('id'))
    const matches = slug
      ? slug === card.slug
      : media === card.media_type && id === card.id
    return matches
      ? jsonResponse({ card })
      : jsonResponse({ error: 'not_found' }, 404)
  }
  if (path === '/api/telegram/downloads') {
    if (mockState.downloadStatus !== 200) {
      return jsonResponse({ error: 'downloads_unavailable' }, mockState.downloadStatus)
    }
    return jsonResponse(mockState.downloads)
  }
  if (path === '/api/catalog') {
    return jsonResponse({ results: mockState.trending })
  }
  return jsonResponse({ error: 'not_found' }, 404)
}

const originalFetch = globalThis.fetch

export const mockFetch = (async (input: any, init: any = {}) => {
  const url = String(typeof input === 'string' ? input : input?.url ?? input)
  const method = String(init.method || input?.method || 'GET').toUpperCase()
  const headers = normalizeHeaders(init.headers || input?.headers)
  const contentType = headers['content-type'] || ''
  let payload: Record<string, any>
  if (
    contentType.includes('multipart/form-data') &&
    init.body &&
    typeof init.body !== 'string' &&
    typeof init.body[Symbol.asyncIterator] === 'function'
  ) {
    const boundary = contentType.match(/boundary="?([^";]+)"?/i)?.[1] || ''
    const chunks: Buffer[] = []
    for await (const chunk of init.body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    payload = decodeMultipart(Buffer.concat(chunks), boundary)
  } else {
    payload = decodeBody(init.body)
  }
  calls.push({ url, method, headers, payload })

  if (url.startsWith('https://api.telegram.org/')) {
    return handleTelegram(url, payload)
  }
  if (url.startsWith(SITE)) {
    return handleSite(new URL(url))
  }
  if (url.startsWith('https://image.tmdb.org/')) {
    if (mockState.imageStatus !== 200) {
      return new Response('missing', { status: mockState.imageStatus })
    }
    return new Response(new Uint8Array(await getPoster()), {
      status: 200,
      headers: { 'content-type': 'image/jpeg' },
    })
  }
  throw new Error(`Unexpected fetch in test: ${url}`)
}) as typeof fetch

globalThis.fetch = mockFetch
void originalFetch

export const restoreFetch = () => {
  globalThis.fetch = originalFetch
}

export const tgCalls = (method?: string): CapturedCall[] =>
  calls.filter(
    (call) =>
      call.url.startsWith('https://api.telegram.org/') &&
      (!method || call.url.endsWith(`/${method}`))
  )

export const siteCalls = (): CapturedCall[] =>
  calls.filter((call) => call.url.startsWith(SITE))

export const markupOf = (call: CapturedCall | undefined) => {
  const raw = call?.payload?.reply_markup
  if (!raw) return undefined
  return typeof raw === 'string' ? JSON.parse(raw) : raw
}

let createBotFactory: null | ((...args: any[]) => any) = null

const loadBotFactory = async () => {
  if (!createBotFactory) {
    const module = await import('../../src/lib/telegram/bot.ts')
    createBotFactory = module.createBot
  }
  return createBotFactory!
}

export const freshBot = async (options: { autoDeleteMs?: number } = {}) => {
  const createBot = await loadBotFactory()
  const bot = createBot(undefined, {
    fetch: mockFetch,
    autoDeleteMs: options.autoDeleteMs ?? -1,
    waitUntil: (promise: Promise<unknown>) => {
      backgroundTasks.push(promise)
    },
  })
  await bot.init()
  return bot
}

let updateSeq = 1
let querySeq = 1

const commandEntities = (text: string) => {
  if (!text.startsWith('/')) return undefined
  const first = text.split(/\s/)[0]
  return [{ type: 'bot_command', offset: 0, length: first.length }]
}

export const messageUpdate = (text: string, userId = USER_ID, chatId = userId) => {
  const entities = commandEntities(text)
  return {
    update_id: updateSeq++,
    message: {
      message_id: updateSeq,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: 'private' as const, first_name: 'Tester' },
      from: { id: userId, is_bot: false, first_name: 'Tester' },
      text,
      ...(entities ? { entities } : {}),
    },
  } as any
}

export const groupMessageUpdate = (
  text: string,
  options: {
    userId?: number
    fromBot?: boolean
    isAutomaticForward?: boolean
    forwardOriginType?: string
    fromId?: number
    senderChat?: boolean
    anonymousAdmin?: boolean
  } = {}
) => {
  const anonymousAdmin = Boolean(options.anonymousAdmin)
  const userId = options.fromId ?? options.userId ?? USER_ID
  return {
    update_id: updateSeq++,
    message: {
      message_id: updateSeq,
      date: Math.floor(Date.now() / 1000),
      chat: { id: GROUP_ID, type: 'supergroup' as const, title: 'Cinehindi Request' },
      from: anonymousAdmin
        ? { id: 1087968824, is_bot: true, first_name: 'GroupAnonymousBot' }
        : {
            id: userId,
            is_bot: Boolean(options.fromBot),
            first_name: options.fromBot ? 'ModBot' : userId === 777000 ? 'Telegram' : 'Member',
          },
      text,
      ...(anonymousAdmin
        ? {
            sender_chat: {
              id: GROUP_ID,
              type: 'supergroup' as const,
              title: 'Cinehindi Request',
            },
          }
        : options.senderChat
          ? {
              sender_chat: {
                id: -1005610261596,
                type: 'channel' as const,
                title: 'Cinehindi',
                username: 'cinehindi_official',
              },
            }
          : {}),
      ...(options.isAutomaticForward ? { is_automatic_forward: true } : {}),
      ...(options.forwardOriginType
        ? { forward_origin: { type: options.forwardOriginType, date: Math.floor(Date.now() / 1000) } }
        : {}),
    },
  } as any
}

export const callbackUpdate = (data: string, userId = USER_ID, chatId = userId) =>
  ({
    update_id: updateSeq++,
    callback_query: {
      id: String(querySeq++),
      from: { id: userId, is_bot: false, first_name: 'Tester' },
      chat_instance: 'test-chat-instance',
      data,
      message: {
        message_id: 1,
        date: Math.floor(Date.now() / 1000),
        chat: { id: chatId, type: 'private' as const },
        text: 'card',
      },
    },
  }) as any

export const inlineUpdate = (query: string, offset = '', userId = USER_ID) =>
  ({
    update_id: updateSeq++,
    inline_query: {
      id: String(900000 + querySeq++),
      from: { id: userId, is_bot: false, first_name: 'Tester' },
      query,
      offset,
    },
  }) as any
