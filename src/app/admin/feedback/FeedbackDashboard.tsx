'use client'

import { useMemo, useState } from 'react'
import { Loader2, RefreshCw, Star, UserRound, Users } from 'lucide-react'
import { FEEDBACK_CATEGORIES } from '@/lib/feedback'

export interface FeedbackRow {
  id: number
  rating: number
  categories: string[]
  wants_next: string | null
  loves: string | null
  contact_email: string | null
  page_path: string | null
  created_at: string
  is_guest: boolean
  display_name: string | null
}

export interface FeedbackOverview {
  total: number
  average: number
  guests: number
  distribution: { rating: number; count: number }[]
  categories: Record<string, number>
  rows: FeedbackRow[]
}

const categoryLabel = (id: string) =>
  FEEDBACK_CATEGORIES.find((category) => category.id === id)?.en ?? id

const ratingTone = (rating: number) => {
  if (rating <= 3) return 'border-red-400/40 bg-red-950/40 text-red-200'
  if (rating <= 6) return 'border-amber-400/40 bg-amber-950/30 text-amber-200'
  return 'border-emerald-400/40 bg-emerald-950/30 text-emerald-200'
}

const formatDate = (value: string) => value.slice(0, 10)

export default function FeedbackDashboard({ initial }: { initial: FeedbackOverview }) {
  const [data, setData] = useState(initial)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const distribution = useMemo(() => {
    const counts = new Map(data.distribution.map((entry) => [entry.rating, entry.count]))
    return Array.from({ length: 10 }, (_, index) => ({
      rating: index + 1,
      count: counts.get(index + 1) ?? 0,
    }))
  }, [data.distribution])

  const maxCount = Math.max(1, ...distribution.map((entry) => entry.count))

  const categories = useMemo(
    () =>
      Object.entries(data.categories).sort(([, a], [, b]) => b - a),
    [data.categories]
  )

  const members = Math.max(0, data.total - data.guests)

  const refresh = async () => {
    setRefreshing(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/feedback?limit=200&offset=0', {
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('refresh_failed')
      setData((await response.json()) as FeedbackOverview)
    } catch {
      setError('Could not refresh feedback. Try again.')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm font-medium text-white transition-colors hover:bg-white/5 disabled:cursor-wait disabled:opacity-60"
        >
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          Refresh
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/40 p-3 text-sm text-red-100">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Responses</p>
          <p className="mt-2 font-display text-3xl font-bold text-white">{data.total}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Average rating</p>
          <p className="mt-2 flex items-center gap-2 font-display text-3xl font-bold text-white">
            {Number(data.average || 0).toFixed(1)}
            <Star className="h-5 w-5 fill-primary text-primary" aria-hidden="true" />
            <span className="text-sm font-medium text-muted-foreground">/ 10</span>
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Signed-in vs guests</p>
          <p className="mt-2 flex items-center gap-4 font-display text-3xl font-bold text-white">
            <span className="flex items-center gap-1.5">
              <UserRound className="h-5 w-5 text-primary" aria-hidden="true" />
              {members}
            </span>
            <span className="flex items-center gap-1.5 text-white/60">
              <Users className="h-5 w-5" aria-hidden="true" />
              {data.guests}
            </span>
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <h2 className="text-sm font-semibold text-white">Rating distribution</h2>
          <ul className="mt-4 space-y-2">
            {distribution.map((entry) => (
              <li key={entry.rating} className="flex items-center gap-3 text-xs">
                <span className="w-5 tabular-nums text-white/50">{entry.rating}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                  <span
                    className="block h-full rounded-full bg-primary/80"
                    style={{ width: `${Math.round((entry.count / maxCount) * 100)}%` }}
                  />
                </span>
                <span className="w-8 text-right tabular-nums text-white/60">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <h2 className="text-sm font-semibold text-white">What to improve</h2>
          {categories.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No categories selected yet.</p>
          ) : (
            <ul className="mt-4 flex flex-wrap gap-2">
              {categories.map(([id, count]) => (
                <li
                  key={id}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-white/75"
                >
                  {categoryLabel(id)}
                  <span className="tabular-nums text-primary">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-card">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Latest responses</h2>
        </div>
        {data.rows.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">
            No feedback yet. Share the site and check back.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {data.rows.map((row) => (
              <li key={row.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold tabular-nums ${ratingTone(row.rating)}`}
                  >
                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                    {row.rating}/10
                  </span>
                  <span className="text-white/50">{formatDate(row.created_at)}</span>
                  <span className="text-white/30">·</span>
                  <span className="text-white/60">
                    {row.is_guest ? 'Guest' : row.display_name || 'Member'}
                  </span>
                  {row.contact_email ? (
                    <span className="truncate text-primary/80">{row.contact_email}</span>
                  ) : null}
                  {row.page_path ? (
                    <span className="truncate text-white/30">{row.page_path}</span>
                  ) : null}
                </div>

                {row.categories.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {row.categories.map((category) => (
                      <span
                        key={category}
                        className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-white/60"
                      >
                        {categoryLabel(category)}
                      </span>
                    ))}
                  </div>
                ) : null}

                {row.wants_next ? (
                  <p className="mt-2 text-sm leading-6 text-white/80">
                    <span className="font-medium text-white/50">Wants next: </span>
                    {row.wants_next}
                  </p>
                ) : null}
                {row.loves ? (
                  <p className="mt-1 text-sm leading-6 text-white/80">
                    <span className="font-medium text-white/50">Loves: </span>
                    {row.loves}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
