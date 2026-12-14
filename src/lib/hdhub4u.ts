// HDHub4u source (primary download provider, 2026-12-14).
// WordPress site with a Typesense search API; download rows live in <h3>-<h5>
// blocks whose anchors point at the hubdrive.blog / hubcdn.club gateways.
// Server-only; Next data cache keeps the search+post fetches warm per title.

export type DownloadProvider = 'HubDrive' | 'WorldFree4u' | 'KatMovie' | 'NextDrive'

export interface SourceMirror {
  provider: DownloadProvider
  quality: string
  sizeText: string
  sizeBytes: number
  url: string
  meta?: string
}

export interface HubPost {
  title: string
  permalink: string
  imdbId: string | null
  postType: string | null
}

const SITE = 'https://new18.hdhub4u.cl'
const TYPESENSE = 'https://search.pingora.fyi/collections/post/documents/search'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0 Safari/537.36'
const REVALIDATE_SECONDS = 6 * 60 * 60
const FETCH_TIMEOUT_MS = 8_000
const DEADLINE_MS = 10_000
const MAX_POSTS = 2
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

const normalizeImdb = (value: string): string | null => {
  const match = value.trim().toLowerCase().match(/^(tt\d{7,10})$/)
  return match ? match[1] : null
}

const TAG_RE = /<[^>]*>/g
const WHITESPACE_RE = /\s+/g
const textOf = (fragment: string): string =>
  fragment.replace(TAG_RE, ' ').replace(WHITESPACE_RE, ' ').trim()

const searchHeaders = {
  Origin: SITE,
  Referer: `${SITE}/search.html`,
  'Sec-Fetch-Mode': 'cors',
  accept: 'application/json',
  'user-agent': USER_AGENT,
}

interface TypesenseDoc {
  imdb_id?: string
  permalink?: string
  post_title?: string
  post_type?: string
}

const queryTypesense = async (params: Record<string, string>): Promise<TypesenseDoc[]> => {
  const search = new URLSearchParams(params)
  try {
    const response = await fetch(`${TYPESENSE}?${search.toString()}`, {
      headers: searchHeaders,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: REVALIDATE_SECONDS },
    })
    if (!response.ok) return []
    const payload = (await response.json()) as { hits?: Array<{ document?: TypesenseDoc }> }
    return (payload.hits ?? [])
      .map((hit) => hit.document)
      .filter((doc): doc is TypesenseDoc => Boolean(doc?.permalink))
  } catch {
    return []
  }
}

const toHubPost = (doc: TypesenseDoc): HubPost | null => {
  if (!doc.permalink) return null
  try {
    // The index still stores permalinks on the old new17 host; keep the path.
    const path = new URL(doc.permalink, SITE).pathname
    if (!path.startsWith('/')) return null
    return {
      title: doc.post_title ?? '',
      permalink: `${SITE}${path}`,
      imdbId: doc.imdb_id ? normalizeImdb(String(doc.imdb_id)) : null,
      postType: doc.post_type ?? null,
    }
  } catch {
    return null
  }
}

export const searchHubPosts = async (
  title: string,
  imdbId: string | null | undefined,
  year: string,
  series: boolean
): Promise<HubPost[]> => {
  const imdb = imdbId ? normalizeImdb(imdbId) : null
  const docs: TypesenseDoc[] = []

  if (imdb) {
    docs.push(
      ...(await queryTypesense({
        q: imdb,
        query_by: 'imdb_id',
        limit: '5',
        page: '1',
      }))
    )
  }

  if (docs.length === 0 && title.trim()) {
    docs.push(
      ...(await queryTypesense({
        q: title.trim(),
        query_by: 'post_title,category,stars,director,imdb_id',
        query_by_weights: '4,2,2,2,4',
        sort_by: 'sort_by_date:desc',
        limit: '15',
        page: '1',
      }))
    )
  }

  const tokens = normalizeForMatch(title).split('-').filter((token) => token.length > 1)
  const seen = new Set<string>()
  const scored = docs
    .map((doc, order) => {
      const post = toHubPost(doc)
      if (!post || seen.has(post.permalink)) return null
      seen.add(post.permalink)
      const path = normalizeForMatch(post.permalink)
      const titleNorm = normalizeForMatch(post.title)
      let score = 0
      if (imdb && post.imdbId === imdb) score += 100
      if (year && (post.title.includes(`(${year})`) || path.includes(`-${year}`))) score += 3
      for (const token of tokens) {
        if (path.includes(token) || titleNorm.includes(token)) score += 2
      }
      if (series && /series|season|episode/i.test(post.title)) score += 1
      if (!series && /full[- ]movie|movie/i.test(post.title)) score += 1
      return { post, score, order }
    })
    .filter((entry): entry is { post: HubPost; score: number; order: number } => entry !== null)
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)

  return scored.slice(0, MAX_POSTS).map((entry) => entry.post)
}

export const fetchHubPostHtml = async (url: string): Promise<string | null> => {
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

const gatewayKind = (url: string, anchorText: string): 'Drive' | 'Instant' | 'Pack' | null => {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    if (host === 'hubdrive.blog') {
      if (parsed.pathname.startsWith('/packs/')) return 'Pack'
      if (parsed.pathname.startsWith('/file/')) return 'Drive'
      return null
    }
    if (host === 'hubcdn.club' && parsed.pathname.startsWith('/file/')) return 'Instant'
    if (/instant/i.test(anchorText)) return 'Instant'
    return null
  } catch {
    return null
  }
}

const ANCHOR_RE = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
const BLOCK_RE = /<h([345])[^>]*>([\s\S]*?)<\/h\1>/gi
const EPISODE_RE = /episode\s*0*(\d+)/i
const SIZE_RE = /([\d]+(?:\.\d+)?)\s*(MB|GB|TB)/i
const QUALITY_RE = /(2160p|1080p|720p|480p)/i

export const parseDownloadRows = (html: string): SourceMirror[] => {
  const mirrors: SourceMirror[] = []
  const seen = new Set<string>()
  let episode: number | null = null

  let block: RegExpExecArray | null
  BLOCK_RE.lastIndex = 0
  while ((block = BLOCK_RE.exec(html)) !== null) {
    const inner = block[2]
    const anchors: Array<{ url: string; text: string }> = []
    let anchor: RegExpExecArray | null
    ANCHOR_RE.lastIndex = 0
    while ((anchor = ANCHOR_RE.exec(inner)) !== null) {
      anchors.push({ url: anchor[1], text: textOf(anchor[2]) })
    }

    const plain = textOf(inner)
    const episodeMatch = plain.match(EPISODE_RE)
    if (episodeMatch && anchors.length === 0) {
      episode = Number(episodeMatch[1])
      continue
    }

    for (const entry of anchors) {
      const kind = gatewayKind(entry.url, entry.text)
      if (!kind || seen.has(entry.url)) continue

      // Movie rows put "1080p MULTi WEB-DL [8.4GB]" in the anchor text;
      // series rows keep quality/size in sibling spans of the same block.
      const labelSource = kind === 'Drive' && /\d{3,4}p/i.test(entry.text) ? entry.text : plain
      const qualityMatch = labelSource.match(QUALITY_RE)
      const quality = qualityMatch
        ? qualityMatch[1].toLowerCase()
        : /\b4k\b/i.test(labelSource)
          ? '4K'
          : 'HD'
      const sizeMatch = labelSource.match(SIZE_RE) ?? plain.match(SIZE_RE)
      const sizeText = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}` : 'Size unknown'

      seen.add(entry.url)
      mirrors.push({
        provider: 'HubDrive',
        quality,
        sizeText,
        sizeBytes: sizeToBytes(sizeText),
        url: entry.url,
        meta:
          kind === 'Pack'
            ? 'Season pack'
            : episode !== null
              ? `Episode ${episode} · ${kind}`
              : kind,
      })
    }
  }

  return mirrors.sort(
    (a, b) => resolutionRank(b.quality) - resolutionRank(a.quality) || b.sizeBytes - a.sizeBytes
  )
}

const resolveHubMirrors = async (
  name: string,
  year: string,
  series: boolean,
  imdbId: string | null | undefined
): Promise<{ mirrors: SourceMirror[]; total: number }> => {
  if (!name.trim()) return { mirrors: [], total: 0 }

  const posts = await searchHubPosts(name, imdbId, year, series)
  for (const post of posts) {
    const html = await fetchHubPostHtml(post.permalink)
    if (!html) continue
    const rows = parseDownloadRows(html)
    if (rows.length > 0) {
      return { mirrors: rows.slice(0, MAX_CARDS), total: rows.length }
    }
  }
  return { mirrors: [], total: 0 }
}

/** Safe for page rendering: resolves to nothing on timeout or any failure. */
export const getHubDriveMirrors = async (
  name: string | null | undefined,
  year: string | number | null | undefined,
  options: { series?: boolean; imdbId?: string | null } = {}
): Promise<{ mirrors: SourceMirror[]; total: number }> => {
  const title = (name ?? '').trim()
  if (title.length < 2) return { mirrors: [], total: 0 }
  const deadline = new Promise<{ mirrors: SourceMirror[]; total: number }>((resolve) => {
    setTimeout(() => resolve({ mirrors: [], total: 0 }), DEADLINE_MS)
  })
  return Promise.race([
    resolveHubMirrors(title, String(year ?? '').slice(0, 4), Boolean(options.series), options.imdbId),
    deadline,
  ])
}
