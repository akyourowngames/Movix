'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { LockKeyhole, Sparkles, X } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'

const TITLE_PATH = /^\/(movie|tv)\//

/**
 * Guests browse freely; clicking a title opens a conversion prompt instead of
 * a hard redirect to login. Direct title URLs still load the detail page and
 * gate only the player (see PlayerGate).
 */
export const GuestWatchPrompt = () => {
  const { user, loading } = useAuth()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const [target, setTarget] = useState<string | null>(null)
  const primaryRef = useRef<HTMLAnchorElement>(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (loading || user) return

    const handler = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      const element = event.target as HTMLElement | null
      const anchor = element?.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return

      const href = anchor.getAttribute('href')
      if (!href || !TITLE_PATH.test(href)) return

      event.preventDefault()
      event.stopPropagation()
      setTarget(href)
    }

    document.addEventListener('click', handler, true)
    return () => document.removeEventListener('click', handler, true)
  }, [loading, user])

  useEffect(() => {
    if (!target) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTarget(null)
    }
    document.addEventListener('keydown', onKey)
    const timer = window.setTimeout(() => primaryRef.current?.focus(), 60)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(timer)
    }
  }, [target])

  const close = () => setTarget(null)
  const next = target ?? '/'

  return (
    <AnimatePresence>
      {target && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
          role="presentation"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-watch-title"
            initial={reduce ? undefined : { y: 24, opacity: 0, scale: 0.98 }}
            animate={reduce ? undefined : { y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? undefined : { y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-white/10 bg-[#0b0c12] p-6 shadow-2xl sm:rounded-3xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <LockKeyhole aria-hidden="true" className="h-6 w-6" />
              </div>
              <button
                type="button"
                onClick={close}
                aria-label={l('Close', 'बंद करें')}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <h2 id="guest-watch-title" className="mt-4 font-display text-2xl font-bold">
              {l('Free account needed', 'फ्री अकाउंट चाहिए')}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {l(
                'Browse everything for free. To watch this title, sign in with a free account — your watchlist, resume points and XP stay in sync.',
                'सब कुछ फ्री में ब्राउज़ करें। यह टाइटल देखने के लिए फ्री अकाउंट से साइन इन करें — वॉचलिस्ट, रेज़्यूम पॉइंट्स और XP सिंक रहेंगे।'
              )}
            </p>
            <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              <li className="flex items-center gap-2">
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                {l('No card needed', 'कार्ड की ज़रूरत नहीं')}
              </li>
              <li className="flex items-center gap-2">
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                {l('Takes 10 seconds', '10 सेकंड में')}
              </li>
              <li className="flex items-center gap-2">
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                {l('Watchlist synced across devices', 'वॉचलिस्ट हर डिवाइस पर सिंक')}
              </li>
            </ul>

            <div className="mt-6 space-y-2">
              <Link
                ref={primaryRef}
                href={`/signup?next=${encodeURIComponent(next)}`}
                className="flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-black transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
              >
                {l('Create free account', 'फ्री अकाउंट बनाएं')}
              </Link>
              <Link
                href={`/login?next=${encodeURIComponent(next)}`}
                className="flex min-h-11 w-full items-center justify-center rounded-full border border-white/15 px-5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
              >
                {l('Sign in', 'साइन इन')}
              </Link>
              <button
                type="button"
                onClick={close}
                className="w-full py-2 text-xs text-muted-foreground transition-colors hover:text-white"
              >
                {l('Keep browsing', 'ब्राउज़ करते रहें')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default GuestWatchPrompt
