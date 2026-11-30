import type { SportsChannel, SportsEvent, SportsQuality } from './types'

const QUALITY_RANK: Record<SportsQuality, number> = {
  '4K': 4,
  FHD: 3,
  HD: 2,
  SD: 1,
}

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  bn: 'Bengali',
  ur: 'Urdu',
  ml: 'Malayalam',
  kn: 'Kannada',
  mr: 'Marathi',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  ar: 'Arabic',
  ne: 'Nepali',
  si: 'Sinhala',
}

export const qualityRank = (quality: string | null | undefined) =>
  QUALITY_RANK[(quality || '') as SportsQuality] ?? 0

export function bestQuality(channels: SportsChannel[]): SportsQuality | null {
  let best: SportsQuality | null = null
  for (const channel of channels) {
    if (!best || qualityRank(channel.quality) > qualityRank(best)) best = channel.quality
  }
  return best
}

export function languageLabel(code: string | null | undefined): string {
  const value = String(code || '').trim().toLowerCase()
  if (!value) return 'Unknown'
  return LANGUAGE_LABELS[value] || value.toUpperCase()
}

export function uniqueLanguages(channels: SportsChannel[], limit = 2): string[] {
  const seen = new Set<string>()
  const labels: string[] = []

  for (const channel of channels) {
    const label = languageLabel(channel.lang)
    if (seen.has(label)) continue
    seen.add(label)
    labels.push(label)
    if (labels.length >= limit) break
  }

  return labels
}

export function extraLanguageCount(channels: SportsChannel[], limit = 2): number {
  const labels = new Set(channels.map((channel) => languageLabel(channel.lang)))
  return Math.max(0, labels.size - limit)
}

export function eventHeading(event: SportsEvent): string {
  const team1 = event.team1?.trim()
  const team2 = event.team2?.trim()
  if (team1 && team2) return `${team1} vs ${team2}`
  return team1 || team2 || event.title
}

export function initials(value: string | null | undefined): string {
  const words = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!words.length) return 'VS'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function sportsEventHref(id: string, timeZone?: string | null): string {
  const path = `/sports/${encodeURIComponent(id)}`
  return timeZone ? `${path}?tz=${encodeURIComponent(timeZone)}` : path
}

export function sportsBrowseHref(timeZone?: string | null): string {
  return timeZone ? `/sports?tz=${encodeURIComponent(timeZone)}` : '/sports'
}

export function hostLabel(url: string | null | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/**
 * Some sources wrap the real player in a redirect page that is now 404 and
 * sends X-Frame-Options. The `src` query carries the actual playable URL.
 */
export function playableChannelUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.pathname.endsWith('/fr.php')) {
      const inner = parsed.searchParams.get('src')
      if (inner && /^https?:\/\//i.test(inner)) return inner
    }
  } catch {
    return url
  }
  return url
}
