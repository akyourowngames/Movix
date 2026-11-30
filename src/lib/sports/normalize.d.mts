import type { SportsEvent } from './types'

export const ENDED_GRACE_MS: number
export function dedupe(events: SportsEvent[]): SportsEvent[]
export function deriveLive(events: SportsEvent[], now?: number): SportsEvent[]
export function prune(events: SportsEvent[], now?: number): SportsEvent[]
export function hasHindi(event: SportsEvent): boolean
export function onlyHindi(events: SportsEvent[]): SportsEvent[]
export function sortFeed(events: SportsEvent[]): SportsEvent[]
export function prepare(
  raw: SportsEvent[],
  options?: { hindi?: boolean; now?: number },
): SportsEvent[]
