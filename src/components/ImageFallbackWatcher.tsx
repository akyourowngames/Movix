'use client'

import { useEffect } from 'react'

const TMDB_PREFIX = 'https://image.tmdb.org/t/p/'

const toProxy = (url: string): string | null => {
  if (!url.startsWith(TMDB_PREFIX)) return null
  const rest = url.slice(TMDB_PREFIX.length)
  const slash = rest.indexOf('/')
  if (slash <= 0) return null
  const size = rest.slice(0, slash)
  const path = `/${rest.slice(slash + 1)}`
  if (!/^[a-z0-9]+$/i.test(size)) return null
  return `/api/image?size=${encodeURIComponent(size)}&path=${encodeURIComponent(path)}`
}

const toDirect = (url: string): string | null => {
  try {
    const parsed = new URL(url, window.location.origin)
    if (parsed.origin !== window.location.origin || parsed.pathname !== '/api/image') return null
    const size = parsed.searchParams.get('size') || ''
    const path = parsed.searchParams.get('path') || ''
    if (!/^[a-z0-9]+$/i.test(size) || !path.startsWith('/')) return null
    return `${TMDB_PREFIX}${size}${path}`
  } catch {
    return null
  }
}

/**
 * TMDB's image CDN is intermittently blocked/slow on some networks. When any
 * poster/avatar fails, retry it through our same-origin proxy (or back to TMDB
 * if the proxy itself failed). Works for both plain <img> and next/image.
 */
export default function ImageFallbackWatcher() {
  useEffect(() => {
    const handler = (event: Event) => {
      const target = event.target
      if (!(target instanceof HTMLImageElement)) return
      if (target.dataset.imgFallback === '1') return
      const current = target.currentSrc || target.getAttribute('src') || ''
      const next = toProxy(current) || toDirect(current)
      if (!next) return
      target.dataset.imgFallback = '1'
      target.removeAttribute('srcset')
      target.removeAttribute('sizes')
      target.src = next
    }
    document.addEventListener('error', handler, true)
    return () => document.removeEventListener('error', handler, true)
  }, [])

  return null
}
