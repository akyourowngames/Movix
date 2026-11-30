export const DEFAULT_SPORTS_TIME_ZONE: string

export function resolveTimeZone(value?: string | null): string
export function formatInstant(iso: string | null | undefined, timeZone?: string): string | null
export function formatEventTimes(
  event: { start_utc?: string | null; end_utc?: string | null },
  timeZone?: string,
): { start: string | null; end: string | null }
export function formatDayKey(iso: string | null | undefined, timeZone?: string): string
export function formatDayHeading(iso: string | null | undefined, timeZone?: string): string
export function formatCountdown(ms: number): string
