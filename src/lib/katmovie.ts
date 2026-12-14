// KatMovieHD source. The new3.katmoviehd.top frontend is a SvelteKit app over
// a hidden WordPress backend (kmhd.me, REST-searchable). Posts link per
// episode/quality to gdlink.dev, which 302s to the GDFlix gateway
// (new11.gdflix.io) whose "Direct Download" resolves through a Cloudflare
// Worker. Only gdlink-family rows are surfaced; legacy posts with
// uptobox/mega/multiup hosts are ignored.

import type { SourceMirror } from './hdhub4u'

const SITE = 'https://kmhd.me'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0 Safari/537.36'
const REVALIDATE_SECONDS = 6 * 60 * 60
const FETCH_TIMEOUT_MS = 8_000
const DEADLINE_MS = 10_000
const MAX_CARDS = 12
const MAX_POSTS = 2
const UNIT_BYTES: Record<string, number> = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }

const sizeToBytes = (raw: string): number => {
  const match = raw.match(/([\d.]+)\s*(KB|MB|GB|TB)/i)
  if (!match) return 0
  const value = Number.parseFloat(match[1])
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value * UNIT_BYTES[match[2].toUpperCase()])
}

const resolutionRank = (quality: string): number => {
  if (/2160p|\b4k\b/i.test(quality)) return 2160
  const match = quality.match(/(\d{3,4})p/i)
  return match ? Number(match[1]) : 0
}

const normalizeForMatch = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const TAG_RE = /<[^>]*>/g
const WHITESPACE_RE = /\s+/g
const textOf = (fragment: string): string =>
  fragment.replace(TAG_RE, ' ').replace(WHITESPACE_RE, ' ').trim()

interface WpPost {
  link?: string
  slug?: string
}

const fetchJson = async <T,>(url: string): Promise<T | null> => {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: REVALIDATE_SECONDS },
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

const fetchHtml = async (url: string): Promise<string | null> => {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: REVALIDATE_SECONDS },
    })
    if (!response.ok) return null
    return await response.text()
  } catch {
    return null
  }
}

const searchPosts = async (query: string): Promise<WpPost[]> => {
  const payload = await fetchJson<unknown>(
    `${SITE}/wp-json/wp/v2/posts?search=${encodeURIComponent(query)}&per_page=10&_fields=link,slug`
  )
  return Array.isArray(payload) ? (payload as WpPost[]) : []
}

const pickPostUrls = (posts: WpPost[], slug: string, year: string, series: boolean): string[] => {
  const scored = posts
    .map((post) => {
      if (!post.link || !post.slug) return null
      const postSlug = normalizeForMatch(post.slug)
      const hasSlug = postSlug === slug || postSlug.startsWith(`${slug}-`)
      if (!hasSlug) return null
      const hasYear = year ? postSlug.includes(`-${year}`) : false
      if (!series && year && !hasYear) return null
      const looksSeries = /season|s\d+/.test(postSlug)
      return { url: post.link, score: (series && looksSeries ? 1 : 0) + (hasYear ? 1 : 0) }
    })
    .filter((entry): entry is { url: string; score: number } => entry !== null)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, MAX_POSTS).map((entry) => entry.url)
}

const GD_LINK_RE = /<a[^>]+href="(https:\/\/gdlink\.dev\/file\/[A-Za-z0-9]+)"[^>]*>([\s\S]*?)<\/a>/gi
const QUALITY_RE = /(2160p|1080p|720p|480p)/i
const SIZE_RE = /\[([\d.]+\s*(?:MB|GB|TB))\]/i
const POST_TITLE_RE = /<h1[^>]*class="[^"]*entry-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i

const parseLinks = (html: string): SourceMirror[] => {
  const titleMatch = html.match(POST_TITLE_RE)
  const pageTitle = titleMatch ? textOf(titleMatch[1]) : ''
  const pageQuality = pageTitle.match(QUALITY_RE)?.[1]?.toLowerCase() ?? null

  const mirrors: SourceMirror[] = []
  const seen = new Set<string>()
  let match: RegExpExecArray | null
  GD_LINK_RE.lastIndex = 0
  while ((match = GD_LINK_RE.exec(html)) !== null) {
    const url = match[1]
    if (seen.has(url)) continue
    seen.add(url)
    const label = textOf(match[2])
    const quality = label.match(QUALITY_RE)?.[1]?.toLowerCase() ?? pageQuality ?? 'HD'
    const sizeMatch = label.match(SIZE_RE)
    const sizeText = sizeMatch ? sizeMatch[1].replace(/\s+/g, '') : 'Size unknown'
    const episodeMatch = label.match(/episode\s*0*(\d+)/i)
    mirrors.push({
      provider: 'KatMovie',
      quality,
      sizeText,
      sizeBytes: sizeToBytes(sizeText),
      url,
      meta: episodeMatch ? `Episode ${Number(episodeMatch[1])} · GDFlix` : 'GDFlix · direct file',
    })
  }

  return mirrors.sort(
    (a, b) => resolutionRank(b.quality) - resolutionRank(a.quality) || b.sizeBytes - a.sizeBytes
  )
}

const resolveMirrors = async (
  name: string,
  year: string,
  series: boolean
): Promise<{ mirrors: SourceMirror[]; total: number }> => {
  const slug = normalizeForMatch(name)
  if (!slug) return { mirrors: [], total: 0 }

  const cleanName = name.replace(/[^a-z0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim()
  const posts = await searchPosts(cleanName)
  for (const postUrl of pickPostUrls(posts, slug, year, series)) {
    const html = await fetchHtml(postUrl)
    if (!html) continue
    const rows = parseLinks(html)
    if (rows.length > 0) {
      return { mirrors: rows.slice(0, MAX_CARDS), total: rows.length }
    }
  }
  return { mirrors: [], total: 0 }
}

/** Safe for page rendering: resolves to nothing on timeout or any failure. */
export const getKatMovieMirrors = async (
  name: string | null | undefined,
  year: string | number | null | undefined,
  options: { series?: boolean } = {}
): Promise<{ mirrors: SourceMirror[]; total: number }> => {
  const title = (name ?? '').trim()
  if (title.length < 2) return { mirrors: [], total: 0 }
  const deadline = new Promise<{ mirrors: SourceMirror[]; total: number }>((resolve) => {
    setTimeout(() => resolve({ mirrors: [], total: 0 }), DEADLINE_MS)
  })
  return Promise.race([
    resolveMirrors(title, String(year ?? '').slice(0, 4), Boolean(options.series)),
    deadline,
  ])
}
