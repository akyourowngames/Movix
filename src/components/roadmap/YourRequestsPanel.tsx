'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Loader2, Send } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import FeedbackTrigger from '@/components/feedback/FeedbackTrigger'
import {
  FEEDBACK_STATUS_META,
  isFeedbackStatus,
  type FeedbackStatus,
} from '@/lib/feedback'

interface MyFeedbackItem {
  id: number
  rating: number
  categories: string[]
  wants_next: string | null
  status: FeedbackStatus
  public_title: string | null
  public_title_hi: string | null
  public_note: string | null
  is_public: boolean
  release_id: string | null
  created_at: string
  updated_at: string
}

const TIMELINE: FeedbackStatus[] = ['new', 'reviewing', 'planned', 'in_progress', 'shipped']

const stepIndex = (status: FeedbackStatus) => {
  const index = TIMELINE.indexOf(status)
  return index === -1 ? -1 : index
}

export default function YourRequestsPanel() {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const [items, setItems] = useState<MyFeedbackItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch('/api/feedback/mine', { cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) return { items: [] }
        if (!response.ok) throw new Error('failed')
        return response.json()
      })
      .then((payload: { items?: MyFeedbackItem[] } | null) => {
        if (cancelled) return
        setItems(
          (payload?.items ?? []).map((item) => ({
            ...item,
            status: isFeedbackStatus(item.status) ? item.status : 'new',
          }))
        )
      })
      .catch(() => {
        if (!cancelled) setError(l('Could not load your requests.', 'आपके अनुरोध लोड नहीं हो सके।'))
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const displayTitle = (item: MyFeedbackItem) => {
    if (item.is_public && item.public_title) {
      return language === 'hi' && item.public_title_hi
        ? item.public_title_hi
        : item.public_title
    }
    return item.wants_next?.trim() || l(`Website rating ${item.rating}/10`, `वेबसाइट रेटिंग ${item.rating}/10`)
  }

  return (
    <section id="your-requests" className="scroll-mt-28">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-primary">{l('Your requests', 'आपके अनुरोध')}</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-white">
            {l('Where your feedback stands', 'आपका फीडबैक कहाँ तक पहुँचा')}
          </h2>
        </div>
        <FeedbackTrigger className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/5">
          <Send className="h-4 w-4" aria-hidden="true" />
          {l('Send more feedback', 'और फीडबैक भेजें')}
        </FeedbackTrigger>
      </div>

      {items === null && !error ? (
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-card p-5 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {l('Loading your requests…', 'आपके अनुरोध लोड हो रहे हैं…')}
        </div>
      ) : error ? (
        <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/40 p-3 text-sm text-red-100">
          {error}
        </p>
      ) : items && items.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-card p-5 text-sm leading-6 text-muted-foreground">
          {l(
            'Nothing yet. Send feedback and it will appear here with a live status.',
            'अभी कुछ नहीं। फीडबैक भेजें और यह यहाँ लाइव स्टेटस के साथ दिखेगा।'
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {items?.map((item) => {
            const index = stepIndex(item.status)
            const meta = FEEDBACK_STATUS_META[item.status]
            const linkable = item.is_public
            return (
              <li key={item.id} className="rounded-2xl border border-white/10 bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{displayTitle(item)}</p>
                    <p className="mt-1 text-xs text-white/45">
                      {l('Sent', 'भेजा')} {item.created_at.slice(0, 10)} · {item.rating}/10
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.tone}`}>
                    {l(meta.en, meta.hi)}
                  </span>
                </div>

                {item.status === 'not_planned' ? (
                  <p className="mt-3 text-xs leading-5 text-white/50">
                    {l(
                      'Not planned right now — we may revisit it later.',
                      'अभी योजना में नहीं — हम बाद में फिर देख सकते हैं।'
                    )}
                  </p>
                ) : (
                  <ol className="mt-4 flex flex-wrap items-center gap-y-2 text-[11px] text-white/40">
                    {TIMELINE.map((status, step) => {
                      const active = step <= index
                      return (
                        <li key={status} className="flex items-center">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                              active
                                ? 'border-primary/40 bg-primary/10 text-primary'
                                : 'border-white/10 bg-white/[0.02]'
                            }`}
                          >
                            {l(FEEDBACK_STATUS_META[status].en, FEEDBACK_STATUS_META[status].hi)}
                          </span>
                          {step < TIMELINE.length - 1 ? (
                            <span aria-hidden="true" className="mx-1 h-px w-3 bg-white/15 sm:w-5" />
                          ) : null}
                        </li>
                      )
                    })}
                  </ol>
                )}

                {linkable ? (
                  <Link
                    href={`/roadmap#request-${item.id}`}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-amber-300"
                  >
                    {l('View on the roadmap', 'रोडमैप पर देखें')}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
