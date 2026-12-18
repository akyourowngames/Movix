import { getTitleDetailsLite } from '@/lib/tmdb'
import type { MediaType, ScorableItem } from '@/lib/recommend'

export interface PopularTitleStat {
  media_type: MediaType
  title_id: number
  views: number
  visitors: number
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const getPopularTitleStats = async (
  days = 30,
  limit = 20
): Promise<PopularTitleStat[]> => {
  if (!supabaseUrl || !supabaseKey) return []
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/popular_titles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ p_days: days, p_limit: limit }),
      cache: 'no-store',
    })
    if (!res.ok) return []
    const rows = (await res.json()) as Array<{
      media_type?: string
      title_id?: number | string
      views?: number | string
      visitors?: number | string
    }>
    if (!Array.isArray(rows)) return []
    return rows
      .map((row) => ({
        media_type: row.media_type === 'tv' ? ('tv' as const) : row.media_type === 'movie' ? ('movie' as const) : null,
        title_id: Number(row.title_id),
        views: Number(row.views) || 0,
        visitors: Number(row.visitors) || 0,
      }))
      .filter(
        (row): row is PopularTitleStat =>
          Boolean(row.media_type && Number.isInteger(row.title_id) && row.title_id > 0)
      )
  } catch {
    return []
  }
}

export const getPopularScoredItems = async (limit = 20): Promise<ScorableItem[]> => {
  const stats = await getPopularTitleStats(30, limit)
  if (stats.length === 0) return []

  const hydrated = await Promise.all(
    stats.map(async (stat): Promise<ScorableItem | null> => {
      const details = await getTitleDetailsLite(stat.media_type, stat.title_id)
      if (!details.ok) return null
      const data = details.data
      return {
        id: stat.title_id,
        mediaType: stat.media_type,
        title:
          (stat.media_type === 'movie' ? data.title : data.name) ||
          data.original_title ||
          data.original_name ||
          'Untitled',
        originalTitle: data.original_title || data.original_name,
        posterPath: data.poster_path ?? null,
        backdropPath: data.backdrop_path ?? null,
        overview: data.overview || '',
        date: data.release_date || data.first_air_date || '',
        rating: data.vote_average ?? 0,
        voteCount: data.vote_count ?? 0,
        popularity: data.popularity ?? 0,
        genreIds: data.genre_ids ?? data.genres?.map((genre) => genre.id) ?? [],
        originalLanguage: data.original_language ?? '',
        adult: data.adult,
        video: data.video,
      }
    })
  )

  return hydrated.filter((item): item is ScorableItem => Boolean(item))
}
