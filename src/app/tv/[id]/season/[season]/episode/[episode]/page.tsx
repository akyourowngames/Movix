import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTVDetails } from '@/lib/tmdb'
import TVPage from '../../../../page'

// Dynamic so unknown episodes return a real 404 status instead of a cached
// not-found body served as 200 by on-demand static generation.
export const dynamic = 'force-dynamic'

interface EpisodeRouteParams {
  id: string
  season: string
  episode: string
}

const loadEpisode = async (params: EpisodeRouteParams) => {
  if (!/^\d{1,9}$/.test(params.id)) return null
  const seasonNumber = Number(params.season)
  const episodeNumber = Number(params.episode)
  if (!Number.isInteger(seasonNumber) || seasonNumber < 1 || seasonNumber > 200) return null
  if (!Number.isInteger(episodeNumber) || episodeNumber < 1 || episodeNumber > 5000) return null

  const show = await getTVDetails(params.id).catch(() => null)
  const seasons = (
    (show as { seasons?: Array<{ season_number?: number; episode_count?: number }> })?.seasons ??
    []
  ).filter(
    (season): season is { season_number: number; episode_count?: number } =>
      typeof season.season_number === 'number' && season.season_number > 0
  )
  const season = seasons.find((entry) => entry.season_number === seasonNumber)
  if (!show || !season) return null
  if (
    typeof season.episode_count === 'number' &&
    season.episode_count > 0 &&
    episodeNumber > season.episode_count
  ) {
    return null
  }

  return { show: show as { name?: string }, seasonNumber, episodeNumber }
}

export async function generateMetadata({
  params,
}: {
  params: EpisodeRouteParams
}): Promise<Metadata> {
  const resolved = await loadEpisode(params).catch(() => null)
  if (!resolved) {
    return { title: 'Episode not found', robots: { index: false, follow: false } }
  }
  const name = resolved.show.name ?? 'Series'
  const title = `${name} S${resolved.seasonNumber}E${resolved.episodeNumber} — Watch Online`
  const description = `Watch ${name} season ${resolved.seasonNumber} episode ${resolved.episodeNumber} online with Hindi audio and multiple servers.`
  return {
    title,
    description,
    alternates: {
      canonical: `/tv/${params.id}/season/${resolved.seasonNumber}/episode/${resolved.episodeNumber}`,
    },
  }
}

export default async function TVEpisodePage({ params }: { params: EpisodeRouteParams }) {
  const resolved = await loadEpisode(params).catch(() => null)
  if (!resolved) notFound()

  return TVPage({
    params: { id: params.id },
    searchParams: {
      season: String(resolved.seasonNumber),
      episode: String(resolved.episodeNumber),
    },
  })
}
