export type SportsQuality = '4K' | 'FHD' | 'HD' | 'SD'

export interface SportsChannel {
  name: string
  url: string
  quality: SportsQuality
  lang: string
  ads: boolean
}

export interface SportsEvent {
  id: string
  source: string
  title: string
  team1: string | null
  team2: string | null
  team1_logo: string | null
  team2_logo: string | null
  league: string | null
  sport: string | null
  cover: string | null
  start_utc: string | null
  end_utc: string | null
  live: boolean
  event_url: string | null
  channels: SportsChannel[]
}

export interface SportsDisplayTimes {
  start: string | null
  end: string | null
}

export interface SportsFeedResponse {
  events: SportsEvent[]
  count: number
  generated_at: string | null
  timezone: string
  display: Record<string, SportsDisplayTimes>
}
