export const DIRECT_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-downloads allow-presentation allow-pointer-lock allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation'

export interface EmbedHostConfig {
  embedUrlPattern: string
  rewriteAssets: boolean
  spoofReferer: boolean
  blockTopNav: boolean
  sandboxFallback: boolean
  proxy: boolean
  frameSandbox: 'direct' | 'none'
  activationGuard: boolean
}

export const EMBED_HOSTS: Record<string, EmbedHostConfig> = {
  'vidsrc.sh': {
    embedUrlPattern: 'https://vidsrc.sh/embed/{type}/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'none',
    activationGuard: true,
  },
  'vidcore.org': {
    embedUrlPattern: 'https://vidcore.org/embed/{type}/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
  'rozgarlelo.modiplay.xyz': {
    embedUrlPattern: 'https://rozgarlelo.modiplay.xyz/embed/tmdb/{type}?id={id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
  'nxsha.space': {
    embedUrlPattern: 'https://nxsha.space/embed/{type}/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
  'player.cinezo.live': {
    embedUrlPattern: 'https://player.cinezo.live/embed/{type}/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
  'cinesrc.st': {
    embedUrlPattern: 'https://cinesrc.st/embed/{type}/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
  'hdplay4u.tv': {
    embedUrlPattern: 'https://hdplay4u.tv/{watch|series}/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
  'hdstream4u.com': {
    embedUrlPattern: 'https://hdstream4u.com/embed/{id}',
    rewriteAssets: false,
    spoofReferer: false,
    blockTopNav: false,
    sandboxFallback: true,
    proxy: false,
    frameSandbox: 'direct',
    activationGuard: false,
  },
}

const DEFAULT_CONFIG: EmbedHostConfig = {
  embedUrlPattern: '',
  rewriteAssets: false,
  spoofReferer: false,
  blockTopNav: false,
  sandboxFallback: true,
  proxy: false,
  frameSandbox: 'none',
  activationGuard: false,
}

const EXTRA_HOSTS = (process.env.EMBED_EXTRA_HOSTS || '')
  .split(',')
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean)

export const ALLOWED_HOSTS: readonly string[] = Array.from(
  new Set([...Object.keys(EMBED_HOSTS), ...EXTRA_HOSTS])
)

export function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, '')
}

export function isAllowedHost(hostname: string, allowedHosts: readonly string[] = ALLOWED_HOSTS): boolean {
  const host = normalizeHostname(hostname)
  if (!host) return false
  return allowedHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
}

export function getHostConfig(hostname: string): EmbedHostConfig {
  const host = normalizeHostname(hostname)
  if (EMBED_HOSTS[host]) return EMBED_HOSTS[host]
  const owner = Object.keys(EMBED_HOSTS)
    .filter((allowed) => host === allowed || host.endsWith(`.${allowed}`))
    .sort((a, b) => b.length - a.length)[0]
  return owner ? EMBED_HOSTS[owner] : DEFAULT_CONFIG
}

export function parseEmbedTarget(raw: string | null, allowedHosts: readonly string[] = ALLOWED_HOSTS): URL | null {
  if (!raw || raw.length > 4096) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  if (url.port && url.port !== '443') return null
  if (!isAllowedHost(url.hostname, allowedHosts)) return null
  return url
}

export function getEmbedHost(url: string): string | null {
  try {
    return parseEmbedTarget(url)?.hostname ?? null
  } catch {
    return null
  }
}

export function buildEmbedProxyUrl(url: string): string {
  return `/api/embed?u=${encodeURIComponent(url)}`
}

export function buildEmbedAssetUrl(url: string): string {
  return `/api/embed-asset?u=${encodeURIComponent(url)}`
}
