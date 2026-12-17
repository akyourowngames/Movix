import { Bot, type Context } from 'grammy'
import { getTelegramConfig, isAdmin } from './config'
import { deliverCard } from './deliver'
import { AUTO_DELETE_MS, defaultWaitUntil, scheduleCleanup, type WaitUntilFn } from './cleanup'
import { getDownloadPayload } from './downloadService'
import {
  ADMIN_ONLY_TEXT,
  HELP_TEXT,
  INLINE_PAGE_SIZE,
  INTRO_TEXT,
  RATE_LIMIT_TEXT,
  SITE_DOWN_TEXT,
  downloadCallbackData,
  type BotKeyboard,
  escapeHtml,
  inlineErrorResult,
  inlineResultFor,
  mirrorsKeyboard,
  mirrorsText,
  noDownloadsKeyboard,
  noDownloadsText,
  parseDownloadCallback,
  providerMenuText,
  providersKeyboard,
  siteKeyboard,
} from './format'
import { normalizeSearchQuery } from './match'
import { isGroupChatType, isProtectedGroupMessage, shouldSkipGroupText } from './groupGate'
import {
  bumpStat,
  rateLimitSearch,
  readMissingQueries,
  readStats,
} from './redis'
import { runInlineSearch, runSearch, sendSearchOutcome } from './searchService'
import { pickRandomTrendingCard, resolveTitle } from './siteApi'
import { parseTitleSlug } from './slug'
import { pushQueryToChannel, pushRandomToChannel } from './channel'
import type { DownloadPayload } from './types'

type HandlerKind = 'message' | 'callback' | 'inline'
type GuardedHandler = (ctx: Context) => Promise<void>

const SAFE_ANSWER_OPTS = { cache_time: 300, is_personal: false } as const

const formatMissingList = (entries: { query: string; count: number }[]): string => {
  if (entries.length === 0) return 'No zero-result searches in the last 30 days.'
  const lines = entries.map((entry, index) => `${index + 1}. ${entry.query} — ${entry.count}×`)
  return `Top ${entries.length} missing searches (last 30 days):\n${lines.join('\n')}`
}

export interface CreateBotOptions {
  fetch?: typeof fetch
  autoDeleteMs?: number
  waitUntil?: WaitUntilFn
}

export const createBot = (token?: string, options: CreateBotOptions = {}): Bot => {
  const config = getTelegramConfig()
  const bot = new Bot(
    token || config.token,
    options.fetch ? { client: { fetch: options.fetch as never } } : undefined
  )
  const site = config.site
  const autoDeleteMs = options.autoDeleteMs ?? AUTO_DELETE_MS
  const waitUntilFn = options.waitUntil ?? defaultWaitUntil

  const scheduleDelete = (
    chatId: number | string | null | undefined,
    messageIds: Array<number | null | undefined>
  ): void => {
    if (chatId === null || chatId === undefined) return
    scheduleCleanup({
      api: bot.api,
      targets: messageIds.map((messageId) => ({ chatId, messageId })),
      delayMs: autoDeleteMs,
      waitUntil: waitUntilFn,
    })
  }

  const answerCallbackSafely = async (ctx: Context, text?: string): Promise<void> => {
    try {
      await ctx.answerCallbackQuery(text ? { text } : undefined)
    } catch {
      // Callback queries can only be answered once; never let that mask a reply.
    }
  }

  const updateInlineCaption = async (
    ctx: Context,
    text: string,
    replyMarkup: BotKeyboard
  ): Promise<void> => {
    try {
      await ctx.editMessageCaption({
        caption: text,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      })
    } catch (error) {
      console.warn('[telegram] inline caption update failed', error)
    }
  }

  const replyEphemeral = async (
    ctx: Context,
    text: string,
    extra?: Record<string, unknown>
  ): Promise<void> => {
    const sent = await ctx.reply(text, extra as never)
    if (ctx.chat?.id) {
      scheduleDelete(ctx.chat.id, [(sent as { message_id?: number } | null)?.message_id])
    }
  }

  // Every human message in DMs and the discussion group disappears instantly;
  // bot replies are scheduled for cleanup. Channel-origin posts, other bots'
  // messages (captcha/welcome) and channel auto-forwards are never touched.
  bot.use(async (ctx, next) => {
    const message = ctx.message
    const chat = ctx.chat
    if (
      message &&
      chat &&
      chat.type !== 'channel' &&
      !isProtectedGroupMessage(
        message as { is_automatic_forward?: boolean; sender_chat?: unknown },
        ctx.from,
        chat.id
      )
    ) {
      try {
        await bot.api.deleteMessage(chat.id, message.message_id)
      } catch {
        // Missing delete rights in a group — still answer the request.
      }
    }
    await next()
  })

  const respondWithFailure = async (ctx: Context, kind: HandlerKind, name: string): Promise<void> => {
    if (kind === 'inline') {
      try {
        await ctx.answerInlineQuery([inlineErrorResult(site)] as never, {
          cache_time: 0,
          is_personal: false,
        })
      } catch (error) {
        console.error('[telegram] inline failure reply failed', name, error)
      }
      return
    }

    if (kind === 'callback') {
      await answerCallbackSafely(ctx, SITE_DOWN_TEXT)
    }

    const chatId = ctx.chat?.id ?? ctx.callbackQuery?.message?.chat.id
    if (!chatId) {
      if (kind === 'callback') {
        await answerCallbackSafely(ctx, 'Search is briefly down, try the site')
      }
      return
    }

    try {
      const sent = await ctx.api.sendMessage(chatId, SITE_DOWN_TEXT, {
        reply_markup: siteKeyboard(site),
      })
      scheduleDelete(chatId, [(sent as { message_id?: number } | null)?.message_id])
    } catch (error) {
      console.error('[telegram] failure reply failed', name, error)
    }
  }

  const guard = (kind: HandlerKind, name: string, handler: GuardedHandler): GuardedHandler => {
    return async (ctx) => {
      try {
        await handler(ctx)
      } catch (error) {
        console.error(`[telegram] ${name} handler failed`, error)
        await respondWithFailure(ctx, kind, name)
      }
    }
  }

  const requireAdmin = async (ctx: Context): Promise<boolean> => {
    if (isAdmin(ctx.from?.id)) return true
    await replyEphemeral(ctx, ADMIN_ONLY_TEXT)
    return false
  }

  const runUserSearch = async (
    ctx: Context,
    chatId: number | string,
    rawQuery: string,
    options: { logMissing: boolean; group?: boolean }
  ): Promise<void> => {
    const normalized = normalizeSearchQuery(rawQuery)
    if (!normalized) {
      if (options.group) return
      const message = await ctx.api.sendMessage(chatId, 'Type a film name to search.')
      scheduleDelete(chatId, [message.message_id])
      return
    }

    const userId = ctx.from?.id ?? 0
    const limit = await rateLimitSearch(userId)
    if (!limit.success) {
      const message = await ctx.api.sendMessage(chatId, RATE_LIMIT_TEXT)
      scheduleDelete(chatId, [message.message_id])
      return
    }

    await bumpStat('searches')
    const { normalized: query, decision } = await runSearch(normalized, {
      userId,
      logMissing: options.logMissing,
    })
    // Groups stay quiet when nothing matches — chatter shouldn't trigger
    // "Nothing for…" replies; moderation bots and admins handle off-topic talk.
    if (options.group && decision.kind === 'none') return
    const outcome = await sendSearchOutcome({ api: ctx.api, chatId, site, normalized: query, decision })
    scheduleDelete(chatId, outcome.messageIds)
  }

  // /start — intro, or resolve a ?start={slug} deep-link payload.
  bot.command(
    'start',
    guard('message', 'start', async (ctx) => {
      const payload = String(ctx.match || '').trim()
      if (!payload) {
        await replyEphemeral(ctx, INTRO_TEXT)
        return
      }

      const parsed = parseTitleSlug(payload)
      if (!parsed) {
        await replyEphemeral(ctx, `I couldn't find that title.\n\n${INTRO_TEXT}`)
        return
      }

      const card = await resolveTitle(payload)
      if (!card) {
        await replyEphemeral(ctx, `That title isn't on CineHindi right now.\n\n${INTRO_TEXT}`)
        return
      }

      if (!ctx.chat?.id) return
      const delivered = await deliverCard(ctx.api, ctx.chat.id, site, card)
      scheduleDelete(ctx.chat.id, [delivered.messageId])
    })
  )

  // /help — search tips, inline mode and site link.
  bot.command(
    'help',
    guard('message', 'help', async (ctx) => {
      await replyEphemeral(ctx, HELP_TEXT(site, ctx.me.username), {
        parse_mode: 'HTML',
        reply_markup: siteKeyboard(site),
      })
    })
  )

  // /random — one title from the site's trending row.
  bot.command(
    'random',
    guard('message', 'random', async (ctx) => {
      if (!ctx.chat?.id) return
      const card = await pickRandomTrendingCard()
      const delivered = await deliverCard(ctx.api, ctx.chat.id, site, card)
      scheduleDelete(ctx.chat.id, [delivered.messageId])
    })
  )

  // /missing — top 20 zero-result searches (admins only).
  bot.command(
    'missing',
    guard('message', 'missing', async (ctx) => {
      if (!(await requireAdmin(ctx))) return
      const entries = await readMissingQueries(20)
      await replyEphemeral(ctx, formatMissingList(entries))
    })
  )

  // /stats — searches today, cards sent, watch clicks, download clicks.
  bot.command(
    'stats',
    guard('message', 'stats', async (ctx) => {
      if (!(await requireAdmin(ctx))) return
      const stats = await readStats()
      await replyEphemeral(
        ctx,
        [
          `CineHindi bot stats — ${stats.day} (IST)`,
          `Searches today: ${stats.searchesToday}`,
          `Cards sent: ${stats.cardsSent} (today: ${stats.cardsSentToday})`,
          `Watch clicks: ${stats.watchClicks} (today: ${stats.watchClicksToday})`,
          `Download clicks: ${stats.downloadClicks} (today: ${stats.downloadClicksToday})`,
        ].join('\n')
      )
    })
  )

  // /push [query] — admin channel drop (trending when no query is given).
  bot.command(
    'push',
    guard('message', 'push', async (ctx) => {
      if (!(await requireAdmin(ctx))) return
      const query = String(ctx.match || '').trim()
      const result = query
        ? await pushQueryToChannel(ctx.api, query)
        : await pushRandomToChannel(ctx.api)

      if (result.ok) {
        if (result.status === 'posted') {
          await replyEphemeral(ctx, `Pushed <b>${escapeHtml(result.card.title)}</b> to the channel.`, {
            parse_mode: 'HTML',
          })
        } else if (result.reason === 'no_match') {
          await replyEphemeral(ctx, 'No catalogue match to push. Try /push <title>.')
        } else if (result.reason === 'no_fresh_trending') {
          await replyEphemeral(ctx, 'Every trending title was posted in the last 14 days. Try /push <title>.')
        } else {
          await replyEphemeral(ctx, 'Channel push skipped for today.')
        }
        return
      }

      if (result.reason === 'site_unavailable') {
        await replyEphemeral(ctx, SITE_DOWN_TEXT, { reply_markup: siteKeyboard(site) })
      } else {
        await replyEphemeral(ctx, "Couldn't post to the channel. Check that the bot is still an admin.")
      }
    })
  )

  // Any non-command text is a search query.
  bot.on(
    'message:text',
    guard('message', 'text-search', async (ctx) => {
      const message = ctx.message
      const text = message?.text
      if (!text) return
      const chat = ctx.chat
      if (!chat?.id) return
      const isGroup = isGroupChatType(chat.type)

      if (isGroup) {
        if (
          isProtectedGroupMessage(
            message as { is_automatic_forward?: boolean; sender_chat?: unknown },
            ctx.from,
            chat.id
          )
        ) {
          return
        }
        if ((message as { via_bot?: unknown }).via_bot) return
        const origin = (message as { forward_origin?: { type?: string } }).forward_origin
        if (origin?.type && origin.type !== 'user') return
        if (text.startsWith('/')) return
        if (shouldSkipGroupText(text)) return
      } else if (text.startsWith('/')) {
        await replyEphemeral(ctx, 'Unknown command. Send a film name to search, or tap /help.')
        return
      }

      await runUserSearch(ctx, chat.id, text, {
        logMissing: true,
        group: isGroup,
      })
    })
  )

  // Inline card buttons: Download opens provider menus; More like this repeats
  // the search with the title's primary genre.
  bot.on(
    'callback_query:data',
    guard('callback', 'callback', async (ctx) => {
      const callback = ctx.callbackQuery
      const data = callback?.data || ''
      const chatId = callback?.message?.chat.id

      const download = parseDownloadCallback(data)
      if (download) {
        await answerCallbackSafely(ctx)
        if (download.kind === 'menu') await bumpStat('download')

        let payload: DownloadPayload
        try {
          payload = await getDownloadPayload(download.mediaType, download.id)
        } catch (error) {
          if (chatId) throw error
          await updateInlineCaption(ctx, SITE_DOWN_TEXT, siteKeyboard(site))
          return
        }

        if (download.kind === 'menu') {
          const hasProviders = payload.providers.length > 0
          const text = hasProviders ? providerMenuText(payload.title) : noDownloadsText(payload.title)
          const markup = hasProviders
            ? providersKeyboard(payload)
            : noDownloadsKeyboard(site, payload.title)
          if (chatId) {
            const message = await ctx.api.sendMessage(chatId, text, {
              parse_mode: 'HTML',
              reply_markup: markup,
            })
            scheduleDelete(chatId, [message.message_id])
          } else {
            await updateInlineCaption(ctx, text, markup)
          }
          return
        }

        const provider = payload.providers.find((entry) => entry.id === download.providerId)
        if (!provider) {
          const expiredText = `<b>${escapeHtml(payload.title.title)}</b>\nThose download links expired. Tap ⬇ Download again.`
          if (chatId) {
            const message = await ctx.api.sendMessage(chatId, expiredText, { parse_mode: 'HTML' })
            scheduleDelete(chatId, [message.message_id])
          } else {
            await updateInlineCaption(ctx, expiredText, {
              inline_keyboard: [
                [{ text: '⬅ Other sources', callback_data: downloadCallbackData(payload.title) }],
              ],
            })
          }
          return
        }

        const text = mirrorsText(payload.title, provider)
        const markup = mirrorsKeyboard(payload.title, provider)
        if (chatId) {
          const message = await ctx.api.sendMessage(chatId, text, {
            parse_mode: 'HTML',
            reply_markup: markup,
          })
          scheduleDelete(chatId, [message.message_id])
        } else {
          await updateInlineCaption(ctx, text, markup)
        }
        return
      }

      if (!data.startsWith('more:')) {
        await answerCallbackSafely(ctx)
        return
      }

      const rawGenre = data.slice('more:'.length)
      let genre = rawGenre
      try {
        genre = decodeURIComponent(rawGenre)
      } catch {
        genre = rawGenre
      }

      if (!chatId) {
        await answerCallbackSafely(
          ctx,
          `Open @${ctx.me.username} and send "${genre}" to browse more.`
        )
        return
      }

      await answerCallbackSafely(ctx)
      await runUserSearch(ctx, chatId, genre, {
        logMissing: true,
        group: isGroupChatType(callback?.message?.chat.type),
      })
    })
  )

  // Inline mode: 20-result cap, 5-minute cache, next_offset paging.
  bot.on(
    'inline_query',
    guard('inline', 'inline', async (ctx) => {
      const inline = ctx.inlineQuery
      if (!inline) return
      const raw = inline.query || ''
      const normalized = normalizeSearchQuery(raw)
      if (!normalized) {
        await ctx.answerInlineQuery([], { ...SAFE_ANSWER_OPTS, next_offset: '' })
        return
      }

      const offset = Math.max(0, Number.parseInt(inline.offset || '0', 10) || 0)
      const { items } = await runInlineSearch(normalized)
      const page = items.slice(offset, offset + INLINE_PAGE_SIZE)
      const nextOffset = offset + INLINE_PAGE_SIZE < items.length
        ? String(offset + INLINE_PAGE_SIZE)
        : ''
      const results = page.map((card) => inlineResultFor(site, card))

      await ctx.answerInlineQuery(results as never, {
        cache_time: 300,
        is_personal: false,
        next_offset: nextOffset,
      })
    })
  )

  bot.catch((error) => {
    console.error('[telegram] unhandled bot error', error)
  })

  return bot
}

type GlobalWithBot = typeof globalThis & { __tgBot?: Bot }
const globalStore = globalThis as GlobalWithBot

export const getBot = (): Bot => {
  if (!globalStore.__tgBot) globalStore.__tgBot = createBot()
  return globalStore.__tgBot
}

export const resetBotForTests = (): void => {
  globalStore.__tgBot = undefined
}
