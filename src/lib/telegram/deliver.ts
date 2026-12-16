import { InputFile, type Api } from 'grammy'
import { preparePoster, PosterUnavailableError } from './poster'
import { captionFor, cardKeyboard } from './format'
import { bumpStat } from './redis'
import type { TelegramTitle } from './types'

export type DeliveryMode = 'photo' | 'text'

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
): Promise<DeliveryMode> => {
  const caption = captionFor(card)
  const reply_markup = cardKeyboard(site, card)

  let mode: DeliveryMode = 'photo'

  try {
    const poster = await preparePoster(card.poster_url)
    try {
      await api.sendPhoto(chatId, new InputFile(poster.buffer, poster.filename), {
        caption,
        parse_mode: 'HTML',
        reply_markup,
      })
    } catch (error) {
      console.error('[telegram] sendPhoto rejected, falling back to text', card.slug, error)
      mode = 'text'
      await api.sendMessage(chatId, caption, {
        parse_mode: 'HTML',
        reply_markup,
      })
    }
  } catch (error) {
    if (!(error instanceof PosterUnavailableError)) throw error
    console.warn('[telegram] poster unavailable, falling back to text', card.slug, error.message)
    mode = 'text'
    await api.sendMessage(chatId, caption, {
      parse_mode: 'HTML',
      reply_markup,
    })
  }

  await bumpStat('cards')
  return mode
}
