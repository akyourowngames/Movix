'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Sparkles, X } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { roadmapTitle, type RoadmapItem } from '@/lib/roadmap'
import {
  CURRENT_RELEASE,
  WHATS_NEW_DISMISSED_EVENT,
  isReleaseUnseen,
  markReleaseSeen,
} from '@/lib/releases'

const OPEN_DELAY_MS = 1200

export default function WhatsNewDialog() {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const [open, setOpen] = useState(false)
  const [shipped, setShipped] = useState<RoadmapItem[]>([])

  useEffect(() => {
    if (!isReleaseUnseen()) return
    const timer = setTimeout(() => setOpen(true), OPEN_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    void fetch(`/api/roadmap?release_id=${encodeURIComponent(CURRENT_RELEASE.id)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { items?: RoadmapItem[] } | null) => {
        if (!cancelled) {
          setShipped(Array.isArray(payload?.items) ? payload.items : [])
        }
      })
      .catch(() => {
        // Shipped-from-feedback is additive; ignore failures.
      })
    return () => {
      cancelled = true
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  const dismiss = () => {
    setOpen(false)
    markReleaseSeen()
    window.dispatchEvent(new Event(WHATS_NEW_DISMISSED_EVENT))
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-primary/25 bg-zinc-950/95 p-5 shadow-2xl animate-[soft-rise-in_180ms_ease-out] sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="whats-new-title" className="font-display text-xl font-semibold text-white">
                {l(CURRENT_RELEASE.title.en, CURRENT_RELEASE.title.hi)}
              </h2>
              <p className="text-xs uppercase tracking-[0.18em] text-white/35">
                {l('Release notes', 'रिलीज़ नोट्स')} · {CURRENT_RELEASE.date}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label={l('Dismiss release notes', 'रिलीज़ नोट्स बंद करें')}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="space-y-3">
          {CURRENT_RELEASE.items.map((item) => (
            <li key={item.en} className="flex gap-2.5 text-sm leading-6 text-white/75">
              <Sparkles className="mt-1 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{l(item.en, item.hi)}</span>
            </li>
          ))}
        </ul>

        {shipped.length > 0 ? (
          <div className="mt-4 rounded-xl border border-primary/25 bg-primary/[0.06] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
              {l('Shipped from your feedback', 'आपके फीडबैक से रिलीज़')}
            </p>
            <ul className="mt-2 space-y-1.5">
              {shipped.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/roadmap#request-${item.id}`}
                    onClick={dismiss}
                    className="text-sm text-white/80 underline-offset-2 transition-colors hover:text-primary hover:underline"
                  >
                    {roadmapTitle(item, language)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <button
          type="button"
          onClick={dismiss}
          className="mt-5 flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {l('Got it', 'समझ गया')}
        </button>
        <p className="mt-2 text-center text-[11px] text-white/35">
          {l('You will only see this once per update.', 'यह हर अपडेट पर सिर्फ़ एक बार दिखेगा।')}
        </p>
      </div>
    </div>
  )
}
