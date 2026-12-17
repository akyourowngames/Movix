'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Bell, X } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'

// Monetag Push Notifications zone 12514099 (sw.js is served from /sw.js).
const PUSH_TAG_SRC = 'https://3nbf4.com/act/files/tag.min.js?z=12514099'
const STORAGE_KEY = 'movix:push-optin'
const VIEW_COUNT_KEY = 'movix:push-optin:views'
const DISMISS_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000
const SHOW_AFTER_VIEWS = 2
const SHOW_DELAY_MS = 9000
const HIDDEN_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/admin',
  '/watch',
  '/watch-party',
  '/account',
  '/profile',
]

type StoredState = { state: 'enabled' | 'dismissed'; at: number }

const readState = (): StoredState | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredState
    return parsed && (parsed.state === 'enabled' || parsed.state === 'dismissed') ? parsed : null
  } catch {
    return null
  }
}

const writeState = (value: StoredState) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    // Storage can be blocked; asking again later is acceptable.
  }
}

const injectPushTag = () => {
  if (document.querySelector('script[data-monetag-push]')) return
  const script = document.createElement('script')
  script.dataset.monetagPush = 'web-push-12514099'
  script.src = PUSH_TAG_SRC
  script.async = true
  document.body.appendChild(script)
}

/**
 * Soft ask for Web Push (Monetag zone 12514099). The browser permission dialog
 * only opens after an explicit click, on the second page of a visit, with a
 * 30-day cooldown after "Not now".
 */
export default function PushOptIn() {
  const pathname = usePathname()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const [visible, setVisible] = useState(false)
  const timerRef = useRef<number | null>(null)

  const hidden = HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return

    const permission = Notification.permission
    const stored = readState()

    if (permission === 'granted') {
      // Already allowed: re-inject quietly so the Monetag worker can refresh the subscription.
      if (stored?.state === 'enabled') injectPushTag()
      return
    }
    if (permission !== 'default') return
    if (stored?.state === 'enabled') return
    if (stored?.state === 'dismissed' && Date.now() - stored.at < DISMISS_COOLDOWN_MS) return
    if (hidden) return

    let views = 0
    try {
      views = Number(sessionStorage.getItem(VIEW_COUNT_KEY) || '0') + 1
      sessionStorage.setItem(VIEW_COUNT_KEY, String(views))
    } catch {
      views = SHOW_AFTER_VIEWS
    }
    if (views < SHOW_AFTER_VIEWS) return

    timerRef.current = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS)
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [pathname, hidden])

  const dismiss = useCallback(() => {
    setVisible(false)
    writeState({ state: 'dismissed', at: Date.now() })
  }, [])

  const enable = useCallback(() => {
    setVisible(false)
    writeState({ state: 'enabled', at: Date.now() })
    // Inject inside the click gesture so user activation still covers the permission prompt.
    injectPushTag()
    try {
      if (Notification.permission === 'default') void Notification.requestPermission()
    } catch {
      // Permission API can throw in embedded webviews; nothing else to do.
    }
  }, [])

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label={l('Enable release notifications', 'रिलीज़ नोटिफिकेशन चालू करें')}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+68px)] left-1/2 z-40 w-[min(420px,calc(100vw-24px))] -translate-x-1/2 sm:bottom-6"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-[#0c0d11]/95 p-4 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
          <Bell className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">
            {l('Get new-release alerts', 'नई रिलीज़ के अलर्ट पाएं')}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {l(
              'One notification when a big title or download drops. No spam — turn it off anytime from your browser.',
              'बड़ी फिल्म या डाउनलोड आने पर एक नोटिफिकेशन। कोई स्पैम नहीं — ब्राउज़र से कभी भी बंद करें।'
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={enable}
              className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-xs font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {l('Enable notifications', 'नोटिफिकेशन चालू करें')}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex min-h-10 items-center rounded-lg border border-white/15 px-4 text-xs font-medium text-white/80 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {l('Not now', 'अभी नहीं')}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={l('Close', 'बंद करें')}
          className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/40 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
