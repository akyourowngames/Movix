import type { Api } from 'grammy'
import {
  ALTERNATE_THRESHOLD,
  SEARCH_LIMIT,
  decideSearch,
  normalizeSearchQuery,
  rankCandidates,
  type SearchDecision,
} from './match'
import {
  logMissingQuery,
  readInlineCache,
  readSearchCache,
  writeInlineCache,
  writeSearchCache,
} from './redis'
import { INLINE_FETCH_LIMIT, buildInlineResults, searchSite } from './siteApi'
import { deliverCard } from './deliver'
import {
  alternatesKeyboard,
  alternatesText,
  notFoundKeyboard,
  notFoundText,
} from './format'
import type { TelegramTitle } from './types'

export interface RunSearchOptions {
  logMissing?: boolean
  userId?: number | null
}

/**
 * Cache-first search. Hits — including misses below the 45 threshold — live
 * in Redis under the normalized query for 10 minutes. Zero-result searches
 * are recorded in the missing-query sorted set on cache miss only.
 */
export const runSearch = async (
  query: string,
  options: RunSearchOptions = {}
): Promise<{ normalized: string; decision: SearchDecision }> => {
  const normalized = normalizeSearchQuery(query)
  if (!normalized) return { normalized, decision: { kind: 'none' } }

  const cached = await readSearchCache(normalized)
  if (cached) return { normalized, decision: cached }

  const { ranked } = await searchSite(normalized, SEARCH_LIMIT)
  const decision = decideSearch(ranked)
  await writeSearchCache(normalized, decision)

  if (decision.kind === 'none' && options.logMissing !== false) {
    await logMissingQuery({ query: normalized, userId: options.userId ?? null })
  }
  return { normalized, decision }
}

export interface SearchOutcomeResult {
  kind: 'match' | 'alternates' | 'none'
  messageIds: number[]
}

const asMessageId = (message: unknown, fallbackId?: number | null): number[] => {
  const id = (message as { message_id?: unknown } | null)?.message_id
  if (typeof id === 'number' && Number.isFinite(id)) return [id]
  return typeof fallbackId === 'number' ? [fallbackId] : []
}

export const sendSearchOutcome = async ({
  api,
  chatId,
  site,
  normalized,
  decision,
}: {
  api: Api
  chatId: number | string
  site: string
  normalized: string
  decision: SearchDecision
}): Promise<SearchOutcomeResult> => {
  if (decision.kind === 'match') {
    const delivered = await deliverCard(api, chatId, site, decision.item as unknown as TelegramTitle)
    return {
      kind: 'match',
      messageIds: delivered.messageId === null ? [] : [delivered.messageId],
    }
  }

  if (decision.kind === 'alternates') {
    const items = decision.items as unknown as TelegramTitle[]
    const message = await api.sendMessage(chatId, alternatesText(items), {
      reply_markup: alternatesKeyboard(site, items),
    })
    return { kind: 'alternates', messageIds: asMessageId(message) }
  }

  const message = await api.sendMessage(chatId, notFoundText(normalized), {
    reply_markup: notFoundKeyboard(site, normalized),
  })
  return { kind: 'none', messageIds: asMessageId(message) }
}

export interface InlineSearchResult {
  normalized: string
  items: TelegramTitle[]
}

/** Inline mode: 5-minute Redis cache, up to 20 ranked photo cards. */
export const runInlineSearch = async (query: string): Promise<InlineSearchResult> => {
  const normalized = normalizeSearchQuery(query)
  if (!normalized) return { normalized, items: [] }

  const cached = await readInlineCache<TelegramTitle>(normalized)
  if (Array.isArray(cached)) return { normalized, items: cached }

  const { candidates } = await searchSite(normalized, INLINE_FETCH_LIMIT)
  const items = buildInlineResults(normalized, candidates, INLINE_FETCH_LIMIT)
  await writeInlineCache(normalized, items)
  return { normalized, items }
}

/** Used by tests to assert inline candidates are ranked and filtered by 45. */
export const inlineItemsFromCandidates = (
  query: string,
  candidates: Parameters<typeof rankCandidates>[1]
): TelegramTitle[] =>
  rankCandidates(query, candidates)
    .filter((item) => item.score >= ALTERNATE_THRESHOLD && Boolean(item.poster_url))
    .slice(0, INLINE_FETCH_LIMIT) as unknown as TelegramTitle[]
