import type { MediaType } from './slug.ts'

export interface TelegramTitle {
  id: number
  media_type: MediaType
  slug: string
  title: string
  original_title: string
  transliterated_title: string
  year: number | null
  release_date: string
  poster_path: string | null
  poster_url: string | null
  overview: string
  tagline: string
  runtime: string
  languages: string[]
  quality: string
  genres: string[]
  genre_ids: number[]
  popularity: number
  vote_average: number
  original_language: string | null
}

export interface SiteSearchResponse {
  results: TelegramTitle[]
}

export interface TrendingItem {
  id: number
  title: string
  media_type?: MediaType
  poster_path?: string | null
  release_date?: string
  vote_average?: number
  genre_ids?: number[]
  original_language?: string
}

export interface TrendingResponse {
  results: TrendingItem[]
}

export interface DownloadMirrorInfo {
  quality: string
  sizeText: string
  sizeBytes?: number
  url: string
  meta?: string
}

export interface DownloadProviderInfo {
  id: string
  name: string
  note: string
  total: number
  mirrors: DownloadMirrorInfo[]
}

export interface DownloadTitleMeta {
  id: number
  media_type: MediaType
  slug: string
  title: string
  year: number | null
}

export interface DownloadPayload {
  title: DownloadTitleMeta
  providers: DownloadProviderInfo[]
}
