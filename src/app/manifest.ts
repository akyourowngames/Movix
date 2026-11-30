import type { MetadataRoute } from 'next'
import { SITE_DESCRIPTION, SITE_NAME } from '@/lib/site'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    scope: '/',
    name: `${SITE_NAME} — Premium Movies & Web Series`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    lang: 'en-IN',
    start_url: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    background_color: '#0b0d0f',
    theme_color: '#0b0d0f',
    categories: ['entertainment', 'video'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    screenshots: [
      { src: '/screenshots/home.png', sizes: '1440x900', type: 'image/png' },
      { src: '/screenshots/browse-mobile.png', sizes: '780x1688', type: 'image/png' },
    ],
    shortcuts: [
      {
        name: 'Search',
        short_name: 'Search',
        url: '/search',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'My list',
        short_name: 'My list',
        url: '/profile',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Roadmap',
        short_name: 'Roadmap',
        url: '/roadmap',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  }
}
