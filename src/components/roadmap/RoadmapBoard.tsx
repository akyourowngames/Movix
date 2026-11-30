'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Loader2, MessageSquarePlus, ThumbsUp } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import FeedbackTrigger from '@/components/feedback/FeedbackTrigger'
import { getGuestFingerprint } from '@/lib/browserId'
import {
  ROADMAP_SECTIONS,
  roadmapTitle,
  type RoadmapItem,
  type RoadmapItemStatus,
  type RoadmapPayload,
} from '@/lib/roadmap'

const sortItems = (items: RoadmapItem[], status: RoadmapItemStatus) => {
  const list = items.filter((item) => item.status === status)
  if (status === 'shipped') {
    return list.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  }
  return list.sort((a, b) => b.vote_count - a.vote_count || b.updated_at.localeCompare(a.updated_at))
}

const statusBadge: Record<RoadmapItemStatus, string> = {
  planned: 'border-primary/40 bg-primary/10 text-primary',
  in_progress: 'border-blue-400/30 bg-blue-950/30 text-blue-200',
  shipped: 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200',
}

export default function RoadmapBoard({
  initial,
  signedIn,
}: {
  initial: RoadmapPayload
  signedIn: boolean
}) {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const [items, setItems] = useState<RoadmapItem[]>(initial.items)
  const [pendingVote, setPendingVote] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (signedIn) return
    let cancelled = false
    void fetch('/api/roadmap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guest_fingerprint: getGuestFingerprint() }),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: RoadmapPayload | null) => {
        if (!cancelled && payload && Array.isArray(payload.items)) setItems(payload.items)
      })
      .catch(() => {
        // The server-rendered list remains usable without vote state.
      })
    return () => {
      cancelled = true
    }
  }, [signedIn])

  const sections = useMemo(
    () =>
      ROADMAP_SECTIONS.map((section) => ({
        ...section,
        items: sortItems(items, section.id),
      })).filter((section) => section.items.length > 0),
    [items]
  )

  const vote = async (item: RoadmapItem) => {
    if (pendingVote !== null) return
    setPendingVote(item.id)
    setError(null)

    const previous = items
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              voted: !entry.voted,
              vote_count: Math.max(0, entry.vote_count + (entry.voted ? -1 : 1)),
            }
          : entry
      )
    )

    try {
      const response = await fetch('/api/roadmap/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, guest_fingerprint: getGuestFingerprint() }),
      })
      if (!response.ok) throw new Error('vote_failed')
      const result = (await response.json()) as { voted: boolean; votes: number }
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, voted: Boolean(result.voted), vote_count: Number(result.votes) || 0 }
            : entry
        )
      )
    } catch {
      setItems(previous)
      setError(l('Could not save your vote. Try again in a moment.', 'वोट सेव नहीं हो सका। थोड़ी देर बाद कोशिश करें।'))
    } finally {
      setPendingVote(null)
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-card p-8 text-center">
        <MessageSquarePlus className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
        <p className="mt-3 font-display text-lg font-semibold text-white">
          {l('The roadmap is warming up', 'रोडमैप अभी तैयार हो रहा है')}
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
          {l(
            'Send the first idea and watch it move from planned to shipped right here.',
            'पहला सुझाव भेजें और इसे यहीं नियोजित से रिलीज़ तक बढ़ते देखें।'
          )}
        </p>
        <FeedbackTrigger className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400">
          {l('Share an idea', 'सुझाव दें')}
        </FeedbackTrigger>
      </div>
    )
  }

  return (
    <div className="space-y-10">
      {error ? (
        <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/40 p-3 text-sm text-red-100">
          {error}
        </p>
      ) : null}

      {sections.map((section) => (
        <section key={section.id} aria-labelledby={`roadmap-${section.id}`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id={`roadmap-${section.id}`} className="font-display text-xl font-semibold text-white">
              {l(section.en, section.hi)}
            </h2>
            <span className="text-xs tabular-nums text-muted-foreground">{section.items.length}</span>
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {section.items.map((item) => (
              <li
                key={item.id}
                id={`request-${item.id}`}
                className="flex scroll-mt-28 flex-col rounded-2xl border border-white/10 bg-card p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge[item.status]}`}
                  >
                    {l(
                      ROADMAP_SECTIONS.find((entry) => entry.id === item.status)?.en || 'Planned',
                      ROADMAP_SECTIONS.find((entry) => entry.id === item.status)?.hi || 'नियोजित'
                    )}
                  </span>
                  {item.status === 'shipped' ? (
                    <Link
                      href="/roadmap#your-requests"
                      className="inline-flex items-center gap-0.5 text-[11px] text-emerald-200/80 hover:text-emerald-100"
                    >
                      {l('Shipped', 'रिलीज़')}
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>

                <h3 className="mt-3 text-base font-semibold leading-6 text-white">
                  {roadmapTitle(item, language)}
                </h3>
                {item.public_note ? (
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">
                    {item.public_note}
                  </p>
                ) : null}

                {item.status !== 'shipped' ? (
                  <button
                    type="button"
                    aria-pressed={item.voted}
                    disabled={pendingVote !== null}
                    onClick={() => void vote(item)}
                    className={`mt-auto inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-wait disabled:opacity-70 sm:mt-4 ${
                      item.voted
                        ? 'border-primary/60 bg-primary/15 text-primary'
                        : 'border-white/15 bg-white/[0.03] text-white/75 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {pendingVote === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="tabular-nums">{item.vote_count}</span>
                    <span className="sr-only">
                      {item.voted
                        ? l('Remove your vote', 'अपना वोट हटाएँ')
                        : l('Upvote this request', 'इस सुझाव को वोट दें')}
                    </span>
                  </button>
                ) : (
                  <p className="mt-auto pt-3 text-xs text-white/40 sm:pt-4">
                    {l('Live on CineHindi', 'CineHindi पर उपलब्ध')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
