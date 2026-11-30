import type { SportsFeedResponse } from './types'

export function getSportsFeed(options?: {
  hindi?: boolean
  timeZone?: string | null
  now?: number
  fallbackEvents?: unknown[]
  fallbackGeneratedAt?: string | null
}): Promise<SportsFeedResponse>
