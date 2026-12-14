// Live "direct mirror" source: TMDB title → vegamovies post → NextDrive links.
// Mirrors the chain traced on 2026-12-14: DLE search → post page h3 quality
// rows → nexdrive.you landing per quality. The landing page is ad-free; ads
// only appear past it on fast-dl.one / vgmlinks.live.
//
// Server-only. Fetches are cached by the Next data cache so the first visit
// per title pays the latency, not every visitor.

export interface DirectMirror {
  quality: string
  sizeText: string
  sizeBytes: number
  url: string
}

const SITE_ORIGINS = ['https://vegamovies29.co.in', 'https://vegamovies23.co.in']
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0 Safari/537.36'
const REVALIDATE_SECONDS = 6 * 60 * 60
const FETCH_TIMEOUT_MS = 8_000
const RESOLVE_DEADLINE_MS = 10_000
const MAX_POSTS_TRIED = 2
const UNIT_BYTES: Record<string, number> = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }

// Post markup pairs a bare quality <h3> ("720p") with a following <h3> link
// row ("Click Here To Download [973MB]" → href). ~ Same row grammar as the
// katmovie line, kept local so this module ships self-contained.
interface PostRow {
  quality: string
  size: string
  url: string
}

const TAG_RE = /<[^>]*>/g
const WHITESPACE_RE = /\s+/g

const textOf = (fragment: string): string =>
  fragment.replace(TAG_RE, ' ').replace(WHITESPACE_RE, ' ').trim()

const attrOf = (fragment: string, name: string): string | null => {
  const marker = `${name}="`
  const start = fragment.indexOf(marker)
  if (start < 0) return null
  const valueStart = start + marker.length
  const end = fragment.indexOf('"', valueStart)
  if (end < 0) return null
  return fragment.slice(valueStart, end)
}

const bracketOf = (text: string): string | null => {
  const open = text.indexOf('[')
  if (open < 0) return null
  const close = text.indexOf(']', open + 1)
  if (close < 0) return null
  return text.slice(open + 1, close).trim()
}

const h3Blocks = (html: string): string[] => {
  const blocks: string[] = []
  let cursor = 0
  for (;;) {
    const open = html.indexOf('<h3', cursor)
    if (open < 0) break
    const openEnd = html.indexOf('>', open)
    if (openEnd < 0) break
    const close = html.indexOf('</h3>', openEnd)
    if (close < 0) break
    blocks.push(html.slice(openEnd + 1, close))
    cursor = close + '</h3>'.length
  }
  return blocks
}

const parsePostRows = (html: string): PostRow[] => {
  const blocks = h3Blocks(html)
  const rows: PostRow[] = []
  for (let i = 0; i < blocks.length; i++) {
    const label = blocks[i]
    if (label.includes('<a')) continue
    const quality = textOf(label)
    if (!quality) continue
    const link = blocks[i + 1]
    if (link === undefined || !link.includes('<a')) continue
    const url = attrOf(link, 'href')
    const size = bracketOf(textOf(link))
    if (!url || !size) continue
    rows.push({ quality, size, url })
    i++
  }
  return rows
}

export const sizeToBytes = (raw: string): number => {
  const match = raw.match(/([\d.]+)\s*(KB|MB|GB|TB)/i)
  if (!match) return 0
  const value = Number.parseFloat(match[1])
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value * UNIT_BYTES[match[2].toUpperCase()])
}

const normalizeForMatch = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const resolutionRank = (quality: string): number => {
  const match = quality.match(/(\d{3,4})p/i)
  return match ? Number(match[1]) : 0
}

const searchUrl = (origin: string, query: string): string =>
  `${origin}/index.php?do=search&subaction=search&story=${encodeURIComponent(query)}`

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

const postCandidates = (searchHtml: string, origin: string): string[] => {
  const urls = new Set<string>()
  const hrefRe = /href="(https?:\/\/[^"]+?\.html)"/g
  let match: RegExpExecArray | null
  while ((match = hrefRe.exec(searchHtml)) !== null) {
    const url = match[1]
    if (!url.startsWith(origin)) continue
    if (!/\/\d+-[a-z0-9-]+\.html$/i.test(url)) continue
    urls.add(url)
  }
  return Array.from(urls)
}

const pickPostUrls = (
  candidates: string[],
  slug: string,
  year: string,
  series: boolean
): string[] => {
  const scored = candidates
    .map((url) => {
      const path = normalizeForMatch(new URL(url).pathname)
      const tail = path.replace(/^\d+-/, '')
      // Slug must sit at the start of the post slug ("bigg-boss-2026-…"), not
      // anywhere in it — otherwise "Bigg Boss" also matches "Bigg Boss Telugu".
      const hasSlug = tail === slug || tail.startsWith(`${slug}-`)
      const hasYear = year ? path.includes(`-${year}`) : false
      const postId = Number.parseInt(path, 10) || 0
      return { url, postId, hasSlug, hasYear, score: (hasSlug ? 2 : 0) + (hasYear ? 1 : 0) }
    })
    // Movies need the release year; series post paths carry the *season* year,
    // so newer seasons of an old show would never match TMDB's first-air year.
    .filter((entry) => entry.hasSlug && (series || !year || entry.hasYear))
    .sort((a, b) => b.score - a.score || b.postId - a.postId)
  return scored.slice(0, MAX_POSTS_TRIED).map((entry) => entry.url)
}

const mirrorsFromPost = (postHtml: string): DirectMirror[] => {
  const rows = parsePostRows(postHtml)
  const seen = new Set<string>()
  const mirrors: DirectMirror[] = []
  for (const row of rows) {
    // The provider rotates TLDs (nexdrive.you, nexdrive.bet, ...).
    if (!/^https?:\/\/nexdrive\.[a-z]{2,}\//i.test(row.url) || seen.has(row.url)) continue
    seen.add(row.url)
    mirrors.push({
      quality: row.quality,
      sizeText: row.size,
      sizeBytes: sizeToBytes(row.size),
      url: row.url,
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
): Promise<DirectMirror[]> => {
  const slug = normalizeForMatch(name)
  if (!slug) return []

  for (const origin of SITE_ORIGINS) {
    const searchHtml = await fetchHtml(searchUrl(origin, name))
    if (!searchHtml) continue

    for (const postUrl of pickPostUrls(postCandidates(searchHtml, origin), slug, year, series)) {
      const postHtml = await fetchHtml(postUrl)
      if (!postHtml) continue
      const mirrors = mirrorsFromPost(postHtml)
      if (mirrors.length > 0) return mirrors
    }
  }
  return []
}

/** Safe for page rendering: resolves to [] on timeout or any failure. */
export const getDirectMirrors = async (
  name: string | null | undefined,
  year: string | number | null | undefined,
  options: { series?: boolean } = {}
): Promise<DirectMirror[]> => {
  const title = (name ?? '').trim()
  if (title.length < 2) return []
  const deadline = new Promise<DirectMirror[]>((resolve) => {
    setTimeout(() => resolve([]), RESOLVE_DEADLINE_MS)
  })
  return Promise.race([
    resolveMirrors(title, String(year ?? '').slice(0, 4), Boolean(options.series)),
    deadline,
  ])
}
