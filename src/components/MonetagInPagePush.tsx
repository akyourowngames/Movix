'use client'

import { useEffect } from 'react'

const ZONE_ID = '12514153'
const SCRIPT_SRC = 'https://nap5k.com/tag.min.js'
const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
}

/**
 * Monetag In-Page Push (zone 12514153) — desktop only. Phones stay ad-free;
 * desktop gets one floating card per title/download page, loaded after paint.
 */
export default function MonetagInPagePush() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (MOBILE_UA.test(navigator.userAgent)) return
    if (window.matchMedia('(max-width: 1023px)').matches) return
    // Tablets (incl. iPadOS reporting a Mac UA) and touch devices are coarse/no-hover.
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    let cancelled = false
    const inject = () => {
      if (cancelled || document.querySelector('script[data-monetag-zone]')) return
      const script = document.createElement('script')
      script.dataset.zone = ZONE_ID
      script.dataset.monetagZone = 'in-page-push'
      script.src = SCRIPT_SRC
      script.async = true
      document.body.appendChild(script)
    }

    const idleWindow = window as IdleWindow
    const timer = window.setTimeout(() => {
      if (idleWindow.requestIdleCallback) {
        idleWindow.requestIdleCallback(inject, { timeout: 2500 })
      } else {
        inject()
      }
    }, 1200)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  return null
}
