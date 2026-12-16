import { getTitleDetailsLite, type TitleDetailsLite } from '@/lib/tmdb'
import type { TMDBMovie } from '@/lib/tmdb'
import { genreNamesFor } from '@/lib/genres'
import { getImageUrl } from '@/lib/catalog'
import { buildTitleSlug, transliterateToLatin, type MediaType } from './slug'
import type { TelegramTitle } from './types'

const LANGUAGE_NAMES: Record<string, string> = {
  hi: 'Hindi',
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  bn: 'Bengali',
  mr: 'Marathi',
  pa: 'Punjabi',
  gu: 'Gujarati',
  ur: 'Urdu',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
  cn: 'Chinese',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  tr: 'Turkish',
  ru: 'Russian',
  it: 'Italian',
  pt: 'Portuguese',
  ar: 'Arabic',
  fa: 'Persian',
  id: 'Indonesian',
  th: 'Thai',
  vi: 'Vietnamese',
  nl: 'Dutch',
  sv: 'Swedish',
  da: 'Danish',
  no: 'Norwegian',
  pl: 'Polish',
  he: 'Hebrew',
  el: 'Greek',
  cs: 'Czech',
  hu: 'Hungarian',
  ro: 'Romanian',
  uk: 'Ukrainian',
}

const yearOfDate = (value?: string | null): number | null => {
  const match = String(value || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : null
}

export const formatRuntime = (mediaType: MediaType, raw: {
  runtime?: number | null
  episode_run_time?: number[]
  number_of_seasons?: number
}): string => {
  if (mediaType === 'tv') {
    const seasons = Number(raw.number_of_seasons) || 0
    if (seasons > 0) return `${seasons} season${seasons === 1 ? '' : 's'}`
    const episodeRuntime = (raw.episode_run_time || []).find((value) => value > 0)
    return episodeRuntime ? `${episodeRuntime}m` : ''
  }
  const minutes = Number(raw.runtime) || 0
  if (minutes <= 0) return ''
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`
}

const languagesFor = (raw: Pick<TitleDetailsLite, 'spoken_languages' | 'original_language'>): string[] => {
  const names: string[] = []
  const add = (language: string | undefined | null) => {
    const clean = (language || '').trim()
    if (clean && !names.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      names.push(clean)
    }
  }
  if (raw.original_language) add(LANGUAGE_NAMES[raw.original_language] || raw.original_language.toUpperCase())
  for (const spoken of raw.spoken_languages || []) {
    const label = spoken.english_name || spoken.name || (spoken.iso_639_1 ? LANGUAGE_NAMES[spoken.iso_639_1] : '')
    add(label)
  }
  return names.slice(0, 2)
}

const transliteratedOf = (title: string, originalTitle: string): string =>
  transliterateToLatin(title) || transliterateToLatin(originalTitle) || title

interface RawTitleLike {
  id: number
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  poster_path?: string | null
  release_date?: string
  first_air_date?: string
  overview?: string
  tagline?: string
  genre_ids?: number[]
  genres?: { id: number; name: string }[]
  popularity?: number
  vote_average?: number
  original_language?: string
  runtime?: number | null
  episode_run_time?: number[]
  number_of_seasons?: number
  spoken_languages?: { english_name?: string; name?: string; iso_639_1?: string }[]
}

export const cardFromRaw = (mediaType: MediaType, raw: RawTitleLike): TelegramTitle => {
  const title = raw.title || raw.name || 'Untitled'
  const originalTitle = raw.original_title || raw.original_name || title
  const releaseDate = raw.release_date || raw.first_air_date || ''
  const genreIds = raw.genre_ids || (raw.genres || []).map((genre) => genre.id)
  const detailGenres = (raw.genres || []).map((genre) => genre.name).filter(Boolean)
  const genres = (detailGenres.length > 0 ? detailGenres : genreNamesFor(genreIds, 3)).slice(0, 3)
  const posterPath = raw.poster_path || null

  return {
    id: raw.id,
    media_type: mediaType,
    slug: buildTitleSlug({ title, originalTitle, mediaType, id: raw.id }),
    title,
    original_title: originalTitle,
    transliterated_title: transliteratedOf(title, originalTitle),
    year: yearOfDate(releaseDate),
    release_date: releaseDate,
    poster_path: posterPath,
    poster_url: posterPath ? getImageUrl(posterPath, 'w1280') : null,
    overview: raw.overview || '',
    tagline: raw.tagline || '',
    runtime: formatRuntime(mediaType, raw),
    languages: languagesFor(raw),
    quality: 'HD',
    genres,
    genre_ids: genreIds,
    popularity: Number(raw.popularity) || 0,
    vote_average: Number(raw.vote_average) || 0,
    original_language: raw.original_language || null,
  }
}

export const enrichCandidate = async (candidate: TelegramTitle): Promise<TelegramTitle> => {
  try {
    const result = await getTitleDetailsLite(candidate.media_type, candidate.id)
    if (!result.ok) return candidate
    const detail = cardFromRaw(candidate.media_type, result.data as RawTitleLike)
    return {
      ...candidate,
      overview: detail.overview || candidate.overview,
      tagline: detail.tagline || candidate.tagline,
      runtime: detail.runtime || candidate.runtime,
      languages: detail.languages.length > 0 ? detail.languages : candidate.languages,
      quality: detail.quality || candidate.quality,
      genres: detail.genres.length > 0 ? detail.genres : candidate.genres,
      poster_path: candidate.poster_path || detail.poster_path,
      poster_url: candidate.poster_url || detail.poster_url,
      transliterated_title: candidate.transliterated_title || detail.transliterated_title,
    }
  } catch (error) {
    console.error('[telegram] candidate enrichment failed', candidate.slug, error)
    return candidate
  }
}

/** Enrich a TMDB search result without mutating its base fields. */
export const candidateFromSearch = (
  raw: TMDBMovie,
  mediaType: MediaType
): TelegramTitle => cardFromRaw(mediaType, raw as unknown as RawTitleLike)

export type ResolveTitleResult =
  | { ok: true; card: TelegramTitle }
  | { ok: false; reason: 'not_found' | 'unavailable' }

export const resolveTitleCard = async (
  mediaType: MediaType,
  id: number
): Promise<ResolveTitleResult> => {
  const result = await getTitleDetailsLite(mediaType, id)
  if (!result.ok) return { ok: false, reason: result.reason }
  return { ok: true, card: cardFromRaw(mediaType, result.data as RawTitleLike) }
}
