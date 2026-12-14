import { sitemapIndex, xmlResponse } from '@/lib/sitemapXml'

export const revalidate = 86400

const MIN_YEAR = 1950

export async function GET() {
  const currentYear = new Date().getFullYear()
  const years: number[] = []
  for (let year = MIN_YEAR; year <= currentYear; year++) years.push(year)

  const shards = [
    '/sitemaps/static.xml',
    '/sitemaps/collections.xml',
    '/sitemaps/seasons.xml',
    ...years.flatMap((year) => [`/sitemaps/movies-${year}.xml`, `/sitemaps/tv-${year}.xml`]),
  ]

  return xmlResponse(sitemapIndex(shards))
}
