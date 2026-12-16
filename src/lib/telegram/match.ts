import { token_set_ratio } from 'fuzzball'
import { normalizeQuery, transliterateToLatin } from './slug.ts'

export interface SearchCandidate {
  id: number
  media_type: 'movie' | 'tv'
  slug: string
  title: string
  original_title?: string | null
  transliterated_title?: string | null
  release_date?: string | null
  year?: number | null
  popularity?: number | null
  poster_path?: string | null
  poster_url?: string | null
  overview?: string | null
  tagline?: string | null
  runtime?: string | null
  languages?: string[] | string | null
  quality?: string | null
  genres?: string[] | null
  genre_ids?: number[] | null
  vote_average?: number | null
  original_language?: string | null
}

export interface RankedCandidate extends SearchCandidate {
  score: number
}

export type SearchDecision =
  | { kind: 'match'; item: RankedCandidate; alternates: RankedCandidate[] }
  | { kind: 'alternates'; items: RankedCandidate[] }
  | { kind: 'none' }

export const MATCH_THRESHOLD = 70
export const ALTERNATE_THRESHOLD = 45
export const MAX_ALTERNATES = 5
export const SEARCH_LIMIT = 8

export const normalizeSearchQuery = normalizeQuery

export const transliteratedTitleOf = (candidate: SearchCandidate): string =>
  (candidate.transliterated_title || '').trim() ||
  transliterateToLatin(candidate.original_title || '') ||
  transliterateToLatin(candidate.title || '')

export const scoreCandidate = (normalizedQuery: string, candidate: SearchCandidate): number => {
  const fields = [
    candidate.title,
    candidate.original_title || '',
    transliteratedTitleOf(candidate),
  ]
    .map((value) => normalizeQuery(value || ''))
    .filter(Boolean)

  let best = 0
  for (const field of fields) {
    const score = token_set_ratio(normalizedQuery, field)
    if (score > best) best = score
  }
  return best
}

export const yearOf = (candidate: SearchCandidate): number => {
  if (typeof candidate.year === 'number' && Number.isFinite(candidate.year)) {
    return candidate.year
  }
  const match = String(candidate.release_date || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : 0
}

export const rankCandidates = (
  query: string,
  candidates: SearchCandidate[]
): RankedCandidate[] => {
  const normalized = normalizeSearchQuery(query)
  if (!normalized) return []

  return candidates
    .map((candidate) => ({
      ...candidate,
      score: scoreCandidate(normalized, candidate),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const popularityDiff = (Number(b.popularity) || 0) - (Number(a.popularity) || 0)
      if (popularityDiff !== 0) return popularityDiff
      return yearOf(b) - yearOf(a)
    })
}

export const decideSearch = (ranked: RankedCandidate[]): SearchDecision => {
  const top = ranked[0]
  if (!top) return { kind: 'none' }

  if (top.score > MATCH_THRESHOLD) {
    const alternates = ranked
      .slice(1)
      .filter((item) => item.score >= ALTERNATE_THRESHOLD)
      .slice(0, MAX_ALTERNATES)
    return { kind: 'match', item: top, alternates }
  }

  const alternates = ranked
    .filter((item) => item.score >= ALTERNATE_THRESHOLD && item.score <= MATCH_THRESHOLD)
    .slice(0, MAX_ALTERNATES)

  if (alternates.length > 0) return { kind: 'alternates', items: alternates }
  return { kind: 'none' }
}
