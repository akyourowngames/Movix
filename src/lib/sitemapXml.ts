import { SITE_URL } from '@/lib/site'

export interface SitemapEntry {
  path: string
  lastModified?: Date
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never'
  priority?: number
}

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

export const sitemapUrlset = (entries: SitemapEntry[]): string => {
  const now = new Date().toISOString()
  const body = entries
    .map((entry) => {
      const loc = escapeXml(`${SITE_URL}${entry.path}`)
      const lastmod = (entry.lastModified ?? new Date()).toISOString()
      return (
        `<url><loc>${loc}</loc>` +
        `<lastmod>${lastmod}</lastmod>` +
        `<changefreq>${entry.changeFrequency ?? 'weekly'}</changefreq>` +
        `<priority>${(entry.priority ?? 0.6).toFixed(2)}</priority></url>`
      )
    })
    .join('')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" data-generated="${now}">` +
    body +
    '</urlset>'
  )
}

export const sitemapIndex = (shardPaths: string[]): string => {
  const now = new Date().toISOString()
  const body = shardPaths
    .map(
      (path) =>
        `<sitemap><loc>${escapeXml(`${SITE_URL}${path}`)}</loc><lastmod>${now}</lastmod></sitemap>`
    )
    .join('')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    body +
    '</sitemapindex>'
  )
}

export const xmlResponse = (body: string): Response =>
  new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, s-maxage=86400, stale-while-revalidate=43200',
    },
  })
