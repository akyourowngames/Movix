export interface DomainRoute {
  action: 'serve' | 'redirect'
  redirectDomain: string | null
}

const CACHE_TTL_MS = 5 * 60 * 1000
const FAILURE_BACKOFF_MS = 30 * 1000
const MAX_CACHE_ENTRIES = 500

const cache = new Map<string, { expiresAt: number; route: DomainRoute }>()
let blockedUntil = 0

const isLocalOrUnknown = (host: string) =>
  host === 'localhost' ||
  host === '::1' ||
  host.includes(':') ||
  host.endsWith('.local') ||
  !host.includes('.')

export const resolveDomainRoute = async (hostname: string): Promise<DomainRoute | null> => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) return null

  const host = hostname.trim().toLowerCase().replace(/\.$/, '')
  if (!host || isLocalOrUnknown(host)) return null

  const now = Date.now()
  const cached = cache.get(host)
  if (cached && cached.expiresAt > now) return cached.route
  if (now < blockedUntil) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/resolve_domain_route`,
      {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_host: host }),
        cache: 'no-store',
        signal: controller.signal,
      }
    )

    if (!response.ok) {
      blockedUntil = now + FAILURE_BACKOFF_MS
      return null
    }

    const data = (await response.json()) as Array<{
      action?: string
      redirect_domain?: string | null
    }>
    const row = Array.isArray(data) ? data[0] : null
    if (!row?.action) return null

    const redirectDomain =
      typeof row.redirect_domain === 'string' ? row.redirect_domain.toLowerCase() : null
    const route: DomainRoute =
      row.action === 'redirect' && redirectDomain && redirectDomain !== host
        ? { action: 'redirect', redirectDomain }
        : { action: 'serve', redirectDomain: null }

    if (cache.size >= MAX_CACHE_ENTRIES) cache.clear()
    cache.set(host, { expiresAt: now + CACHE_TTL_MS, route })
    return route
  } catch {
    blockedUntil = Date.now() + FAILURE_BACKOFF_MS
    return null
  } finally {
    clearTimeout(timer)
  }
}
