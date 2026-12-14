import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTVDetails } from '@/lib/tmdb'
import TVPage from '../../page'

// Dynamic so unknown seasons return a real 404 status instead of a cached
// not-found body served as 200 by on-demand static generation.
export const dynamic = 'force-dynamic'

interface SeasonRouteParams {
  id: string
  season: string
}

const loadSeason = async (params: SeasonRouteParams) => {
  if (!/^\d{1,9}$/.test(params.id)) return null
  const seasonNumber = Number(params.season)
  if (!Number.isInteger(seasonNumber) || seasonNumber < 1 || seasonNumber > 200) return null

  const show = await getTVDetails(params.id).catch(() => null)
  const seasons = ((show as { seasons?: Array<{ season_number?: number }> })?.seasons ?? []).filter(
    (season): season is { season_number: number } =>
      typeof season.season_number === 'number' && season.season_number > 0
  )
  if (!show || !seasons.some((season) => season.season_number === seasonNumber)) return null

  return { show: show as { name?: string }, seasonNumber }
}

export async function generateMetadata({
  params,
}: {
  params: SeasonRouteParams
}): Promise<Metadata> {
  const resolved = await loadSeason(params).catch(() => null)
  if (!resolved) {
    return { title: 'Season not found', robots: { index: false, follow: false } }
  }
  const name = resolved.show.name ?? 'Series'
  const title = `${name} Season ${resolved.seasonNumber} — Watch Online`
  const description = `Watch every episode of ${name} season ${resolved.seasonNumber} online with Hindi audio, subtitles and multiple servers.`
  return {
    title,
    description,
    alternates: { canonical: `/tv/${params.id}/season/${resolved.seasonNumber}` },
  }
}

export default async function TVSeasonPage({ params }: { params: SeasonRouteParams }) {
  const resolved = await loadSeason(params).catch(() => null)
  if (!resolved) notFound()

  return TVPage({
    params: { id: params.id },
    searchParams: { season: String(resolved.seasonNumber) },
  })
}
