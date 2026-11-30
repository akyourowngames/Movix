import snapshot from './feed-snapshot.json'
import { getSportsFeed as readSportsFeed } from './feed.mjs'
import type { SportsFeedResponse } from './types'

interface SportsFeedOptions {
  hindi?: boolean
  timeZone?: string | null
  now?: number
}

/**
 * Vercel functions have no writable `.data` store. The pipeline syncs a
 * snapshot into this module, which is bundled into the server build.
 */
export function getSportsFeed(options: SportsFeedOptions = {}): Promise<SportsFeedResponse> {
  return readSportsFeed({
    ...options,
    fallbackEvents: snapshot.events as unknown[],
    fallbackGeneratedAt: snapshot.generated_at,
  }) as Promise<SportsFeedResponse>
}
