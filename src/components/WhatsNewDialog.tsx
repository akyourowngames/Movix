'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Sparkles } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import NoticeModal from '@/components/NoticeModal'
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

  return (
    <NoticeModal
      open={open}
      onDismiss={dismiss}
      labelledBy="whats-new-title"
      icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
      title={l(CURRENT_RELEASE.title.en, CURRENT_RELEASE.title.hi)}
      eyebrow={`${l('Release notes', 'रिलीज़ नोट्स')} · ${CURRENT_RELEASE.date}`}
      dismissLabel={l('Dismiss release notes', 'रिलीज़ नोट्स बंद करें')}
      footer={
        <>
          <button
            type="button"
            onClick={dismiss}
            className="flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {l('Got it', 'समझ गया')}
          </button>
          <p className="mt-2 text-center text-[11px] text-white/35">
            {l('You will only see this once per update.', 'यह हर अपडेट पर सिर्फ़ एक बार दिखेगा।')}
          </p>
        </>
      }
    >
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
    </NoticeModal>
  )
}
