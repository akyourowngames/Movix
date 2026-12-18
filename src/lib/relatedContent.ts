import type { Movie } from '@/lib/data'
import { getDiscoverMovies, getDiscoverTV, getPersonDetails } from '@/lib/tmdb'
import {
  dedupe,
  isAcceptable,
  isTelevisionFriendly,
  normalizeTMDBItem,
  toRankedMovie,
  type MediaType,
  type ScorableItem,
  type TMDBItemLike,
} from '@/lib/recommend'

export interface PersonCredit extends TMDBItemLike {
  media_type?: string
}

export interface PersonDetails {
  id: number
  name?: string
  biography?: string
  profile_path?: string | null
  known_for_department?: string
  birthday?: string | null
  place_of_birth?: string | null
  combined_credits?: {
    cast?: PersonCredit[]
    crew?: PersonCredit[]
  }
}

const toMovies = (items: ScorableItem[]): Movie[] => {
  const nowMs = Date.now()
  return items.map((item) => toRankedMovie(item, nowMs))
}

const sortByPopularity = (items: ScorableItem[]) =>
  [...items].sort(
    (a, b) => b.popularity - a.popularity || b.voteCount - a.voteCount || a.id - b.id
  )

export const creditsToMovies = (
  credits: PersonCredit[],
  mediaType: MediaType | 'both',
  options?: { excludeId?: number; limit?: number }
): Movie[] => {
  const nowMs = Date.now()
  const excludeId = options?.excludeId
  const limit = options?.limit ?? 14

  const items = credits
    .map((raw) => {
      if (raw.media_type !== 'movie' && raw.media_type !== 'tv') return null
      if (mediaType !== 'both' && raw.media_type !== mediaType) return null
      if (excludeId !== undefined && raw.id === excludeId) return null
      return normalizeTMDBItem(raw, raw.media_type)
    })
    .filter((item): item is ScorableItem => Boolean(item))
    .filter((item) => isAcceptable(item, nowMs) && isTelevisionFriendly(item))

  return toMovies(sortByPopularity(dedupe(items)).slice(0, limit))
}

export const getPersonFilmography = async (
  personId: string
): Promise<{ movies: Movie[]; shows: Movie[] }> => {
  const person = (await getPersonDetails(personId)) as PersonDetails | null
  const credits = person?.combined_credits?.cast || []
  return {
    movies: creditsToMovies(credits, 'movie', { limit: 24 }),
    shows: creditsToMovies(credits, 'tv', { limit: 24 }),
  }
}

export const getActorRail = async (
  personId: number,
  exclude: { mediaType: MediaType; id: number },
  limit = 14
): Promise<Movie[]> => {
  try {
    const person = (await getPersonDetails(String(personId))) as PersonDetails | null
    const credits = person?.combined_credits?.cast || []
    if (credits.length === 0) return []

    const nowMs = Date.now()
    const items = credits
      .map((raw) => {
        if (raw.media_type !== 'movie' && raw.media_type !== 'tv') return null
        if (raw.media_type === exclude.mediaType && raw.id === exclude.id) return null
        return normalizeTMDBItem(raw, raw.media_type)
      })
      .filter((item): item is ScorableItem => Boolean(item))
      .filter((item) => isAcceptable(item, nowMs) && isTelevisionFriendly(item))

    return toMovies(sortByPopularity(dedupe(items)).slice(0, limit))
  } catch {
    return []
  }
}

export const getGenreRail = async (
  mediaType: MediaType,
  genreId: number,
  excludeId: number,
  limit = 14
): Promise<Movie[]> => {
  try {
    const today = new Date().toISOString().slice(0, 10)
    const params = {
      with_genres: genreId,
      sort_by: 'popularity.desc',
      'vote_count.gte': mediaType === 'movie' ? 60 : 20,
      ...(mediaType === 'movie'
        ? { 'primary_release_date.lte': today }
        : { 'first_air_date.lte': today }),
      page: 1,
    }
    const response =
      mediaType === 'movie'
        ? await getDiscoverMovies(params)
        : await getDiscoverTV(params)
    if (!response.ok) return []

    const nowMs = Date.now()
    const items = response.results
      .filter((raw) => raw.id !== excludeId)
      .map((raw) => normalizeTMDBItem(raw, mediaType))
      .filter((item) => isAcceptable(item, nowMs))

    return toMovies(dedupe(items).slice(0, limit))
  } catch {
    return []
  }
}
