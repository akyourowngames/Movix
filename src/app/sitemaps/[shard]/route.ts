import type { NextRequest } from 'next/server'
import { CATEGORIES, browsePathFor } from '@/lib/categories'
import { COLLECTIONS } from '@/lib/collections'
import { GENRES, genrePath } from '@/lib/genres'
import { sitemapUrlset, xmlResponse, type SitemapEntry } from '@/lib/sitemapXml'
import { getCatalogDiscover, getCatalogTrending, getTVDetails } from '@/lib/tmdb'

export const revalidate = 86400
export const maxDuration = 60

const MIN_YEAR = 1950
const MOVIE_PAGES_PER_YEAR = 12
const TV_PAGES_PER_YEAR = 8
const SEASON_SHOW_LIMIT = 24

const staticEntries = (): SitemapEntry[] => [
  { path: '/', priority: 1, changeFrequency: 'daily' },
  { path: '/browse', priority: 0.9, changeFrequency: 'daily' },
  { path: '/leaderboard', priority: 0.6, changeFrequency: 'daily' },
  { path: '/roadmap', priority: 0.6, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.4, changeFrequency: 'monthly' },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
  ...GENRES.map((genre) => ({
    path: genrePath(genre),
    priority: 0.7,
    changeFrequency: 'weekly' as const,
  })),
  ...CATEGORIES.map((category) => ({
    path: browsePathFor('all', category.id),
    priority: category.group === 'spotlight' ? 0.8 : 0.7,
    changeFrequency: 'daily' as const,
  })),
]

const yearEntries = async (media: 'movie' | 'tv', year: number): Promise<SitemapEntry[]> => {
  const pages = media === 'movie' ? MOVIE_PAGES_PER_YEAR : TV_PAGES_PER_YEAR
  const responses = await Promise.all(
    Array.from({ length: pages }, (_, index) =>
      getCatalogDiscover(media, {
        sort_by: 'popularity.desc',
        page: index + 1,
        ...(media === 'movie'
          ? { primary_release_year: year }
          : { first_air_date_year: year }),
      })
    )
  )

  const seen = new Set<number>()
  const entries: SitemapEntry[] = []
  for (const response of responses) {
    if (!response.ok) continue
    for (const item of response.data.results ?? []) {
      if (!item?.id || (item as { adult?: boolean }).adult) continue
      if (seen.has(item.id)) continue
      seen.add(item.id)
      entries.push({
        path: `/${media}/${item.id}`,
        priority: 0.6,
        changeFrequency: 'weekly',
      })
    }
  }
  return entries
}

const collectionEntries = (): SitemapEntry[] =>
  COLLECTIONS.map((collection) => ({
    path: `/collection/${collection.id}`,
    priority: 0.7,
    changeFrequency: 'monthly' as const,
  }))

const seasonEntries = async (): Promise<SitemapEntry[]> => {
  const [trending, discover] = await Promise.all([
    getCatalogTrending('tv', 1),
    getCatalogDiscover('tv', { sort_by: 'popularity.desc', page: 1 }),
  ])
  const shows = new Map<number, string>()
  for (const item of trending.ok ? trending.data.results ?? [] : []) {
    if (item?.id) shows.set(item.id, item.name ?? '')
  }
  for (const item of discover.ok ? discover.data.results ?? [] : []) {
    if (item?.id) shows.set(item.id, item.name ?? '')
  }

  const ids = Array.from(shows.keys()).slice(0, SEASON_SHOW_LIMIT)
  const entries: SitemapEntry[] = []
  for (let start = 0; start < ids.length; start += 8) {
    const batch = ids.slice(start, start + 8)
    const details = await Promise.all(
      batch.map((id) =>
        getTVDetails(String(id)).catch(() => null)
      )
    )
    for (const detail of details) {
      const seasons = (detail as { seasons?: Array<{ season_number?: number }> })?.seasons ?? []
      const id = (detail as { id?: number })?.id
      if (!id) continue
      for (const season of seasons) {
        const number = season.season_number
        if (typeof number !== 'number' || number <= 0) continue
        entries.push({
          path: `/tv/${id}/season/${number}`,
          priority: 0.6,
          changeFrequency: 'weekly',
        })
      }
    }
  }
  return entries
}

export async function GET(_request: NextRequest, { params }: { params: { shard: string } }) {
  const shard = params.shard.replace(/\.xml$/i, '')
  const currentYear = new Date().getFullYear()

  if (shard === 'static') {
    return xmlResponse(sitemapUrlset(staticEntries()))
  }
  if (shard === 'collections') {
    return xmlResponse(sitemapUrlset(collectionEntries()))
  }
  if (shard === 'seasons') {
    return xmlResponse(sitemapUrlset(await seasonEntries()))
  }

  const yearMatch = shard.match(/^(movies|tv)-(\d{4})$/)
  if (yearMatch) {
    const year = Number(yearMatch[2])
    if (year < MIN_YEAR || year > currentYear) {
      return new Response('Not found', { status: 404 })
    }
    const media = yearMatch[1] === 'movies' ? 'movie' : 'tv'
    return xmlResponse(sitemapUrlset(await yearEntries(media, year)))
  }

  return new Response('Not found', { status: 404 })
}
