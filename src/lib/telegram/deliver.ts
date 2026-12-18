import { InputFile, type Api } from 'grammy'
import { preparePoster, PosterUnavailableError } from './poster.ts'
import {
  captionFor,
  cardKeyboard,
  releaseCaptionFor,
  releaseKeyboard,
  releaseSpecsFromDownloads,
  type BotKeyboard,
} from './format.ts'
import { bumpStat, type StatMetric } from './redis.ts'
import type { DownloadPayload, TelegramTitle } from './types.ts'

export type DeliveryMode = 'photo' | 'text'

export interface DeliveryResult {
  mode: DeliveryMode
  messageId: number | null
}

export interface DeliverCardOptions {
  caption?: string
  reply_markup?: BotKeyboard
  stat?: StatMetric
}

const messageIdOf = (message: unknown): number | null => {
  const id = (message as { message_id?: unknown } | null)?.message_id
  return typeof id === 'number' && Number.isFinite(id) ? id : null
}

/**
 * Sends a title card. Poster fetch/processing failures — and Telegram photo
 * rejections — fall back to sendMessage with the exact same HTML caption and
 * keyboard. Successful deliveries bump the `cards` statistic.
 */
export const deliverCard = async (
  api: Api,
  chatId: number | string,
  site: string,
  card: TelegramTitle,
  options: DeliverCardOptions = {}
): Promise<DeliveryResult> => {
  const caption = options.caption ?? captionFor(card)
  const reply_markup = options.reply_markup ?? cardKeyboard(site, card)
  const stat = options.stat ?? 'cards'

  let mode: DeliveryMode = 'photo'
  let delivered: unknown = null

  try {
    const poster = await preparePoster(card.poster_url)
    try {
      delivered = await api.sendPhoto(chatId, new InputFile(poster.buffer, poster.filename), {
        caption,
        parse_mode: 'HTML',
        reply_markup,
      })
    } catch (error) {
      console.error('[telegram] sendPhoto rejected, falling back to text', card.slug, error)
      mode = 'text'
      delivered = await api.sendMessage(chatId, caption, {
        parse_mode: 'HTML',
        reply_markup,
      })
    }
  } catch (error) {
    if (!(error instanceof PosterUnavailableError)) throw error
    console.warn('[telegram] poster unavailable, falling back to text', card.slug, error.message)
    mode = 'text'
    delivered = await api.sendMessage(chatId, caption, {
      parse_mode: 'HTML',
      reply_markup,
    })
  }

  await bumpStat(stat)
  return { mode, messageId: messageIdOf(delivered) }
}

export const deliverReleaseCard = async (
  api: Api,
  chatId: number | string,
  site: string,
  card: TelegramTitle,
  payload: DownloadPayload
): Promise<DeliveryResult> => {
  const specs = releaseSpecsFromDownloads(payload)
  return deliverCard(api, chatId, site, card, {
    caption: releaseCaptionFor(card, specs),
    reply_markup: releaseKeyboard(site, card),
    stat: 'releases',
  })
}
