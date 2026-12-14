// WorldFree4u source (WordPress, REST-searchable).
// Post grammar pairs an <h4> quality label ("Aaram 2026 [Hindi-ORG] HDRip 720p
// AAC ESub 5.1 [960Mb]") with an <h4> row linking to linkos.club — their own
// ad-free "links" hub, one page per quality that then lists the four GDFlix-
// family gates (ShareDrive / MultiCloud / MovCloud / GDFlix).
// We surface one mirror per quality pointing at that hub page.

import type { SourceMirror } from './hdhub4u'

const SITE = 'https://worldfree4u.associates'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0 Safari/537.36'
const REVALIDATE_SECONDS = 6 * 60 * 60
const FETCH_TIMEOUT_MS = 8_000
const DEADLINE_MS = 10_000
const MAX_CARDS = 12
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

const fetchHtml = async (url: string, headers: Record<string, string> = {}): Promise<string | null> => {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html', ...headers },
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
  try {
    const url = `${SITE}/wp-json/wp/v2/posts?search=${encodeURIComponent(query)}&per_page=10&_fields=link,slug`
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: REVALIDATE_SECONDS },
    })
    if (!response.ok) return []
    const payload = (await response.json()) as unknown
    return Array.isArray(payload) ? (payload as WpPost[]) : []
  } catch {
    return []
  }
}

const pickPost = (posts: WpPost[], slug: string, year: string, series: boolean): WpPost | null => {
  return (
    posts.find((post) => {
      if (!post.link || !post.slug) return false
      const postSlug = normalizeForMatch(post.slug)
      const hasSlug = postSlug === slug || postSlug.startsWith(`${slug}-`)
      if (!hasSlug) return false
      if (series) return postSlug.includes('season') || postSlug.includes(`-${year}`) || !year
      return postSlug.includes(`-${year}`)
    }) ?? null
  )
}

const BLOCK_RE = /<h([234])[^>]*>([\s\S]*?)<\/h\1>/gi
const LINKOS_RE = /href="(https:\/\/linkos\.club\/[^"]+)"/
const QUALITY_RE = /(2160p|1080p|720p|480p)/i
const SIZE_RE = /\[([\d.]+\s*(?:MB|GB|TB))\]/i
const EPISODE_RE = /episode\s*0*(\d+)/i

const parseQualityRows = (html: string): SourceMirror[] => {
  const blocks: string[] = []
  let block: RegExpExecArray | null
  BLOCK_RE.lastIndex = 0
  while ((block = BLOCK_RE.exec(html)) !== null) {
    blocks.push(block[2])
  }

  const mirrors: SourceMirror[] = []
  const seen = new Set<string>()
  let episode: number | null = null

  for (let i = 0; i < blocks.length; i++) {
    const inner = blocks[i]
    const linkMatch = inner.match(LINKOS_RE)
    if (linkMatch) {
      // Link row: quality/size live in the preceding label block.
      const label = textOf(blocks[i - 1] ?? '')
      const qualityMatch = label.match(QUALITY_RE)
      if (!qualityMatch || seen.has(linkMatch[1])) continue
      const sizeMatch = label.match(SIZE_RE)
      const quality = qualityMatch[1].toLowerCase()
      const sizeText = sizeMatch ? sizeMatch[1].replace(/\s+/g, '') : 'Size unknown'
      seen.add(linkMatch[1])
      mirrors.push({
        provider: 'WorldFree4u',
        quality,
        sizeText,
        sizeBytes: sizeToBytes(sizeText),
        url: linkMatch[1],
        meta:
          episode !== null
            ? `Episode ${episode} · 4 mirror hosts`
            : '4 mirror hosts inside',
      })
      continue
    }

    const plain = textOf(inner)
    const episodeMatch = plain.match(EPISODE_RE)
    if (episodeMatch) episode = Number(episodeMatch[1])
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
  const query = series ? cleanName : `${cleanName} ${year}`.trim()
  const posts = await searchPosts(query)
  const post = pickPost(posts, slug, year, series)
  if (!post?.link) return { mirrors: [], total: 0 }

  const html = await fetchHtml(post.link)
  if (!html) return { mirrors: [], total: 0 }
  const rows = parseQualityRows(html)
  return { mirrors: rows.slice(0, MAX_CARDS), total: rows.length }
}

/** Safe for page rendering: resolves to nothing on timeout or any failure. */
export const getWorldFree4uMirrors = async (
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
