import type { TelegramTitle } from './types.ts'

export const CARD_BUTTONS = {
  watch: '▶ Watch now',
  download: '⬇ Download',
  more: 'More like this',
  share: 'Share',
} as const

export const escapeHtml = (value: string): string =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

export const siteBase = (site: string): string => site.trim().replace(/\/+$/, '')

export const watchUrl = (site: string, slug: string): string =>
  `${siteBase(site)}/watch/${encodeURIComponent(slug)}?utm_source=telegram&utm_medium=bot`

export const downloadUrl = (site: string, slug: string): string =>
  `${siteBase(site)}/download/${encodeURIComponent(slug)}?utm_source=telegram&utm_medium=bot`

export const searchUrl = (site: string, query: string): string =>
  `${siteBase(site)}/search?q=${encodeURIComponent(query)}`

export const shareUrl = (site: string, slug: string): string =>
  `https://t.me/share/url?url=${encodeURIComponent(watchUrl(site, slug))}`

export const truncate = (value: string, max = 120): string => {
  const clean = value.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, Math.max(0, max - 1)).replace(/\s+\S*$/, '')}…`
}

const oneLineTagline = (card: Pick<TelegramTitle, 'tagline' | 'overview'>): string => {
  const tagline = (card.tagline || '').replace(/\s+/g, ' ').trim()
  if (tagline) return truncate(tagline, 120)
  const overview = (card.overview || '').replace(/\s+/g, ' ').trim()
  if (!overview) return 'Watch it now on CineHindi.'
  const firstSentence = overview.match(/^.*?[.!?](?=\s|$)/)?.[0] || overview
  return truncate(firstSentence, 120)
}

export const primaryGenreOf = (card: Pick<TelegramTitle, 'genres' | 'title'>): string =>
  (card.genres || []).map((genre) => genre.trim()).find(Boolean) || card.title

export const captionFor = (card: TelegramTitle): string => {
  const year = card.year || (card.release_date || '').slice(0, 4) || '—'
  const languages = card.languages?.length ? card.languages.join(', ') : 'Audio'
  const quality = card.quality || 'HD'
  const runtime = card.runtime || '—'
  const genres = (card.genres || []).slice(0, 3).join(', ') || 'Featured'
  return [
    `<b>${escapeHtml(card.title)}</b> (${escapeHtml(String(year))})`,
    `${escapeHtml(languages)} · ${escapeHtml(quality)} · ${escapeHtml(runtime)}`,
    escapeHtml(oneLineTagline(card)),
    escapeHtml(genres),
  ].join('\n')
}

export interface InlineKeyboardButton {
  text: string
  url?: string
  callback_data?: string
}

export const cardKeyboard = (site: string, card: TelegramTitle) => {
  const genre = encodeURIComponent(primaryGenreOf(card)).slice(0, 48)
  return {
    inline_keyboard: [
      [
        { text: CARD_BUTTONS.watch, url: watchUrl(site, card.slug) },
        { text: CARD_BUTTONS.download, url: downloadUrl(site, card.slug) },
      ],
      [
        { text: CARD_BUTTONS.more, callback_data: `more:${genre}` },
        { text: CARD_BUTTONS.share, url: shareUrl(site, card.slug) },
      ],
    ],
  }
}

export const siteKeyboard = (site: string, label = 'Open CineHindi') => ({
  inline_keyboard: [[{ text: label, url: siteBase(site) }]],
})

export const notFoundKeyboard = (site: string, query: string) => ({
  inline_keyboard: [
    [{ text: 'Search on the site', url: searchUrl(site, query) }],
  ],
})

export const alternatesKeyboard = (site: string, items: TelegramTitle[]) => ({
  inline_keyboard: items.map((item, index) => [
    {
      text: `${index + 1}. ${item.title}${item.year ? ` (${item.year})` : ''}`,
      url: watchUrl(site, item.slug),
    },
  ]),
})

export const alternatesText = (items: TelegramTitle[]): string => {
  const lines = items.map((item, index) => {
    const year = item.year ? ` (${item.year})` : ''
    return `${index + 1}. ${item.title}${year}`
  })
  return `Closest matches —\n${lines.join('\n')}`
}

export const notFoundText = (query: string): string =>
  `Nothing for "${query}" yet.`

export const INTRO_TEXT =
  'I find films and shows on CineHindi and hand you the watch and download links.\n\nType a film name to search.'

export const HELP_TEXT = (site: string, botUsername?: string): string => {
  const inlineExample = botUsername ? `@${botUsername} pathaan` : '@this bot + a film name'
  return [
    '<b>How to search</b>',
    'Send any film or show name — I’ll match the closest title and give you watch and download buttons.',
    '',
    '<b>Inline mode</b>',
    `Type ${escapeHtml(inlineExample)} in any chat to share a title card without leaving the conversation.`,
    '',
    '<b>Commands</b>',
    '/random — pick something from today’s trending row',
    '/help — show this note',
    '',
    `<a href="${escapeHtml(siteBase(site))}">Open CineHindi</a>`,
  ].join('\n')
}

export const RATE_LIMIT_TEXT =
  'You’re searching a little fast — give it a minute and try again.'

export const SITE_DOWN_TEXT = 'Search is briefly down, try the site'

export const ADMIN_ONLY_TEXT = 'That command is for CineHindi admins only.'

export const emptyInlineAnswer = { results: [], cache_time: 300, is_personal: false }

export const INLINE_PAGE_SIZE = 10

export const inlineResultFor = (site: string, card: TelegramTitle) => {
  const poster = card.poster_url || ''
  return {
    type: 'photo' as const,
    id: card.slug,
    photo_url: poster,
    thumb_url: poster,
    thumbnail_url: poster,
    photo_width: 780,
    photo_height: 1170,
    title: `${card.title}${card.year ? ` (${card.year})` : ''}`,
    description: [card.languages?.join(', '), card.quality, card.runtime].filter(Boolean).join(' · '),
    caption: captionFor(card),
    parse_mode: 'HTML' as const,
    reply_markup: cardKeyboard(site, card),
  }
}

export const inlineErrorResult = (site: string) => ({
  type: 'article' as const,
  id: 'cinehindi-site-down',
  title: SITE_DOWN_TEXT,
  description: 'Tap to open CineHindi',
  input_message_content: {
    message_text: `${SITE_DOWN_TEXT}\n${siteBase(site)}`,
  },
  reply_markup: siteKeyboard(site),
})
