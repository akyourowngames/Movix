/* CineHindi service worker: offline shell, cached pages, posters. */
/* Monetag push/vignette worker (zone 12514099) — verified via /sw.js at site root. */
self.options = {
    "domain": "3nbf4.com",
    "zoneId": 12514099
}
self.lary = ""
importScripts('https://3nbf4.com/act/files/service-worker.min.js?r=sw')

const VERSION = '2026-12-17-1'
const SHELL_CACHE = `ch-shell-${VERSION}`
const PAGE_CACHE = `ch-pages-${VERSION}`
const ASSET_CACHE = `ch-assets-${VERSION}`
const IMAGE_CACHE = `ch-images-${VERSION}`
const CACHE_NAMES = [SHELL_CACHE, PAGE_CACHE, ASSET_CACHE, IMAGE_CACHE]

const SHELL_URLS = ['/offline.html', '/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png']

const PAGE_EXACT = new Set(['/', '/browse', '/search', '/roadmap', '/privacy', '/about', '/sports'])
const PAGE_PREFIXES = ['/movie/', '/tv/', '/genre/']

const PAGE_LIMIT = 25
const ASSET_LIMIT = 80
const IMAGE_LIMIT = 120

const isPrivatePath = (pathname) =>
  pathname === '/login' ||
  pathname === '/signup' ||
  pathname === '/forgot-password' ||
  pathname === '/reset-password' ||
  pathname.startsWith('/api/') ||
  pathname.startsWith('/admin') ||
  pathname.startsWith('/auth') ||
  pathname.startsWith('/account') ||
  pathname.startsWith('/profile') ||
  pathname.startsWith('/watch-party')

const isCacheablePage = (pathname) =>
  PAGE_EXACT.has(pathname) || PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))

const trim = async (cacheName, limit) => {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  if (keys.length <= limit) return
  await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)))
}

const cacheFirst = async (request, cacheName, limit) => {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached

  const response = await fetch(request)
  if (response && (response.ok || response.type === 'opaque')) {
    await cache.put(request, response.clone())
    void trim(cacheName, limit)
  }
  return response
}

const staleWhileRevalidate = async (request, cacheName, limit) => {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)

  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok) {
        await cache.put(request, response.clone())
        void trim(cacheName, limit)
      }
      return response
    })
    .catch(() => null)

  return cached || (await network) || Response.error()
}

const handleNavigation = async (event) => {
  const request = event.request
  if (request.headers.get('RSC') === '1') return fetch(request)

  try {
    const response = await fetch(request)
    const url = new URL(request.url)
    if (response && response.ok && isCacheablePage(url.pathname)) {
      const cache = await caches.open(PAGE_CACHE)
      await cache.put(request, response.clone())
      void trim(PAGE_CACHE, PAGE_LIMIT)
    }
    return response
  } catch {
    const cached = await caches.match(request, { cacheName: PAGE_CACHE })
    if (cached) return cached
    const offline = await caches.match('/offline.html', { cacheName: SHELL_CACHE })
    return offline || Response.error()
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      await Promise.all(
        SHELL_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      )
      await self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set(CACHE_NAMES)
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith('ch-') && !keep.has(name))
          .map((name) => caches.delete(name))
      )
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin === self.location.origin) {
    if (isPrivatePath(url.pathname)) return

    if (request.mode === 'navigate') {
      event.respondWith(handleNavigation(event))
      return
    }

    if (url.pathname.startsWith('/_next/static/')) {
      event.respondWith(cacheFirst(request, ASSET_CACHE, ASSET_LIMIT))
      return
    }

    if (
      url.pathname.startsWith('/fonts/') ||
      url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/icons/') ||
      url.pathname === '/icon.svg'
    ) {
      event.respondWith(staleWhileRevalidate(request, ASSET_CACHE, ASSET_LIMIT))
    }
    return
  }

  if (url.hostname === 'image.tmdb.org' && url.pathname.startsWith('/t/p/')) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE, IMAGE_LIMIT))
  }
})
