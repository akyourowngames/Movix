import { InputFile, type Api } from 'grammy'
import { preparePoster, PosterUnavailableError } from './poster.ts'
import { captionFor, cardKeyboard } from './format.ts'
import { bumpStat } from './redis.ts'
import type { TelegramTitle } from './types.ts'

export type DeliveryMode = 'photo' | 'text'

export interface DeliveryResult {
  mode: DeliveryMode
  messageId: number | null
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
  card: TelegramTitle
): Promise<DeliveryResult> => {
  const caption = captionFor(card)
  const reply_markup = cardKeyboard(site, card)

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

  await bumpStat('cards')
  return { mode, messageId: messageIdOf(delivered) }
}
