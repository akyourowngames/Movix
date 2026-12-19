'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Share, Smartphone, X } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { useFeedback } from '@/components/feedback/FeedbackProvider'
import { useToast } from '@/components/ui/toast'
import { isReleaseUnseen, WHATS_NEW_DISMISSED_EVENT } from '@/lib/releases'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

declare global {
  interface Window {
    __chInstallEvent?: BeforeInstallPromptEvent
  }
}

const DISMISS_KEY = 'cinehindi:install-dismissed:v1'
const DISMISS_MS = 30 * 24 * 60 * 60 * 1000
const SHOW_DELAY_MS = 30000

const readDismissed = () => {
  try {
    const value = Number(window.localStorage.getItem(DISMISS_KEY) || 0)
    return Date.now() - value < DISMISS_MS
  } catch {
    return true
  }
}

const writeDismissed = () => {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    // Dismissal is best-effort.
  }
}

const inStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (window.navigator as unknown as { standalone?: boolean }).standalone === true

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

type Mode = 'hidden' | 'chromium' | 'ios'

export default function InstallPrompt() {
  const { language } = useLanguage()
  const { isOpen } = useFeedback()
  const toast = useToast()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  const deferred = useRef<BeforeInstallPromptEvent | null>(null)
  const [mode, setMode] = useState<Mode>('hidden')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (readDismissed() || inStandalone()) return

    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false

    const evaluate = () => {
      if (cancelled || readDismissed() || inStandalone() || isReleaseUnseen()) return
      const event = window.__chInstallEvent
      if (event) {
        deferred.current = event
        setMode('chromium')
      } else if (isIos()) {
        setMode('ios')
      }
    }

    const schedule = () => {
      timer = setTimeout(evaluate, SHOW_DELAY_MS)
    }

    const onPrompt = (event: Event) => {
      event.preventDefault()
      window.__chInstallEvent = event as BeforeInstallPromptEvent
    }

    const onInstalled = () => {
      writeDismissed()
      setMode('hidden')
      toast({
        title: l('CineHindi installed', 'CineHindi इंस्टॉल हो गया'),
        description: l('Open it from your home screen anytime.', 'अब इसे होम स्क्रीन से खोलें।'),
        tone: 'success',
      })
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    if (isReleaseUnseen()) {
      window.addEventListener(WHATS_NEW_DISMISSED_EVENT, schedule, { once: true })
    } else {
      schedule()
    }

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      window.removeEventListener(WHATS_NEW_DISMISSED_EVENT, schedule)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const close = () => {
    writeDismissed()
    setMode('hidden')
  }

  const install = async () => {
    const event = deferred.current
    if (!event || busy) return
    setBusy(true)
    try {
      await event.prompt()
      const choice = await event.userChoice
      if (choice.outcome === 'accepted') {
        toast({
          title: l('Installing CineHindi', 'CineHindi इंस्टॉल हो रहा है'),
          description: l('It will appear on your home screen.', 'यह आपकी होम स्क्रीन पर आएगा।'),
          tone: 'success',
        })
      }
      writeDismissed()
      setMode('hidden')
    } catch {
      setMode('hidden')
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'hidden' || isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm sm:inset-auto sm:bottom-5 sm:left-4 sm:z-30 sm:block sm:w-[340px] sm:bg-transparent sm:p-0 sm:backdrop-blur-none"
      onClick={close}
    >
      <div
        role="dialog"
        aria-label={l('Install CineHindi', 'CineHindi इंस्टॉल करें')}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-950/95 p-4 shadow-2xl backdrop-blur-xl animate-[soft-rise-in_180ms_ease-out] sm:max-w-none"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            {mode === 'ios' ? (
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Download className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">
              {mode === 'ios'
                ? l('Add CineHindi to your home screen', 'CineHindi को होम स्क्रीन पर जोड़ें')
                : l('Install CineHindi', 'CineHindi इंस्टॉल करें')}
            </p>
            <p className="mt-1 text-xs leading-5 text-white/55">
              {mode === 'ios'
                ? l(
                    'Tap the Share button in Safari, then choose Add to Home Screen.',
                    'Safari में Share बटन दबाएँ, फिर Add to Home Screen चुनें।'
                  )
                : l(
                    'Full-screen browsing, faster launches and an offline page for bad networks.',
                    'फुल-स्क्रीन ब्राउज़िंग, तेज़ लॉन्च और कमज़ोर नेटवर्क के लिए ऑफ़लाइन पेज।'
                  )}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={l('Dismiss install prompt', 'इंस्टॉल प्रॉम्प्ट बंद करें')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {mode === 'chromium' ? (
            <button
              type="button"
              onClick={() => void install()}
              disabled={busy}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-black transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {l('Install app', 'ऐप इंस्टॉल करें')}
            </button>
          ) : (
            <span className="inline-flex min-h-10 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-white/70">
              <Share className="h-4 w-4 text-primary" aria-hidden="true" />
              {l('Share → Add to Home Screen', 'Share → Add to Home Screen')}
            </span>
          )}
          <button
            type="button"
            onClick={close}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-medium text-white transition-colors hover:bg-white/5"
          >
            {l('Not now', 'अभी नहीं')}
          </button>
        </div>
      </div>
    </div>
  )
}
