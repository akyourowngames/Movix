import type { Api } from 'grammy'
import { getTelegramConfig } from './config'
import { deliverCard, type DeliveryMode } from './deliver'
import {
  acquireChannelDayLock,
  markChannelPosted,
  recentChannelSlugs,
  releaseChannelDayLock,
} from './redis'
import { runSearch } from './searchService'
import {
  SiteUnavailableError,
  fetchTrending,
  pickRandomTrendingCard,
  pickUnpostedTrendingCard,
  resolveTitleById,
} from './siteApi'
import type { TelegramTitle } from './types'

export const CHANNEL_DEDUPE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

export type ChannelPushResult =
  | { ok: true; status: 'posted'; card: TelegramTitle; mode: DeliveryMode }
  | { ok: true; status: 'skipped'; reason: 'already_posted_today' | 'no_fresh_trending' | 'no_match' }
  | { ok: false; reason: 'site_unavailable' | 'channel_unavailable' }

const postCard = async (
  api: Api,
  channelId: string,
  site: string,
  card: TelegramTitle
): Promise<ChannelPushResult> => {
  try {
    const delivery = await deliverCard(api, channelId, site, card)
    await markChannelPosted(card.slug)
    return { ok: true, status: 'posted', card, mode: delivery.mode }
  } catch (error) {
    if (error instanceof SiteUnavailableError) {
      return { ok: false, reason: 'site_unavailable' }
    }
    console.error('[telegram] channel post failed', error)
    return { ok: false, reason: 'channel_unavailable' }
  }
}

/**
 * Daily channel drop: one trending title that has not been posted in the last
 * 14 days. A Redis day-lock makes hourly/manual retries idempotent.
 */
export const pushTrendingToChannel = async (
  api: Api,
  options: { force?: boolean } = {}
): Promise<ChannelPushResult> => {
  const config = getTelegramConfig()
  const force = Boolean(options.force)

  if (!force) {
    const acquired = await acquireChannelDayLock()
    if (!acquired) return { ok: true, status: 'skipped', reason: 'already_posted_today' }
  }

  try {
    const recent = await recentChannelSlugs(CHANNEL_DEDUPE_WINDOW_MS)
    const card = await pickUnpostedTrendingCard(recent)
    if (!card) {
      if (!force) await releaseChannelDayLock()
      return { ok: true, status: 'skipped', reason: 'no_fresh_trending' }
    }
    const result = await postCard(api, config.channelId, config.site, card)
    if (!result.ok && !force) await releaseChannelDayLock()
    return result
  } catch (error) {
    if (!force) await releaseChannelDayLock()
    if (error instanceof SiteUnavailableError) {
      return { ok: false, reason: 'site_unavailable' }
    }
    console.error('[telegram] daily channel push failed', error)
    return { ok: false, reason: 'channel_unavailable' }
  }
}

/** Admin /push: push the best search match (or a specific title) immediately. */
export const pushQueryToChannel = async (
  api: Api,
  query: string
): Promise<ChannelPushResult> => {
  const config = getTelegramConfig()
  try {
    const { decision } = await runSearch(query, { logMissing: false })
    const card =
      decision.kind === 'match'
        ? (decision.item as unknown as TelegramTitle)
        : decision.kind === 'alternates'
          ? (decision.items[0] as unknown as TelegramTitle)
          : null
    if (!card) return { ok: true, status: 'skipped', reason: 'no_match' }
    return postCard(api, config.channelId, config.site, card)
  } catch (error) {
    if (error instanceof SiteUnavailableError) {
      return { ok: false, reason: 'site_unavailable' }
    }
    console.error('[telegram] /push failed', error)
    return { ok: false, reason: 'channel_unavailable' }
  }
}

/** Admin /push with no query: force a fresh trending title. */
export const pushRandomToChannel = async (api: Api): Promise<ChannelPushResult> => {
  const config = getTelegramConfig()
  try {
    const recent = await recentChannelSlugs(CHANNEL_DEDUPE_WINDOW_MS)
    const fresh = await pickUnpostedTrendingCard(recent)
    const card = fresh || (await pickRandomTrendingCard())
    return postCard(api, config.channelId, config.site, card)
  } catch (error) {
    if (error instanceof SiteUnavailableError) {
      return { ok: false, reason: 'site_unavailable' }
    }
    console.error('[telegram] /push (random) failed', error)
    return { ok: false, reason: 'channel_unavailable' }
  }
}

/** Used by the admin callback/test helper if a card is resolved elsewhere. */
export const pushResolvedCardToChannel = async (
  api: Api,
  card: TelegramTitle
): Promise<ChannelPushResult> => {
  const config = getTelegramConfig()
  return postCard(api, config.channelId, config.site, card)
}

export { fetchTrending, resolveTitleById }
