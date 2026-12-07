'use client'

import { useMemo, useState } from 'react'
import { Loader2, Pencil, RefreshCw, Star, UserRound, Users } from 'lucide-react'
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_META,
  isFeedbackStatus,
  type FeedbackStatus,
} from '@/lib/feedback'
import FeedbackRowEditor from './FeedbackRowEditor'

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
  avatar_url: string | null
  user_email: string | null
  status: string
  public_title: string | null
  public_title_hi: string | null
  public_note: string | null
  is_public: boolean
  release_id: string | null
  updated_at: string
  vote_count: number
}

export interface FeedbackOverview {
  total: number
  average: number
  guests: number
  distribution: { rating: number; count: number }[]
  categories: Record<string, number>
  statuses?: Record<string, number>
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

const statusMeta = (status: string) =>
  isFeedbackStatus(status) ? FEEDBACK_STATUS_META[status] : FEEDBACK_STATUS_META.new

const countStatuses = (rows: FeedbackRow[]): Record<string, number> => {
  const counts: Record<string, number> = {}
  for (const row of rows) {
    counts[row.status] = (counts[row.status] ?? 0) + 1
  }
  return counts
}

export default function FeedbackDashboard({ initial }: { initial: FeedbackOverview }) {
  const [data, setData] = useState(initial)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | FeedbackStatus>('all')
  const [editingId, setEditingId] = useState<number | null>(null)

  const distribution = useMemo(() => {
    const counts = new Map(data.distribution.map((entry) => [entry.rating, entry.count]))
    return Array.from({ length: 10 }, (_, index) => ({
      rating: index + 1,
      count: counts.get(index + 1) ?? 0,
    }))
  }, [data.distribution])

  const maxCount = Math.max(1, ...distribution.map((entry) => entry.count))
  const categories = useMemo(
    () => Object.entries(data.categories).sort(([, a], [, b]) => b - a),
    [data.categories]
  )
  const statusCounts = useMemo(
    () => (data.statuses && Object.keys(data.statuses).length > 0 ? data.statuses : countStatuses(data.rows)),
    [data.statuses, data.rows]
  )
  const rows = useMemo(
    () => (filter === 'all' ? data.rows : data.rows.filter((row) => row.status === filter)),
    [data.rows, filter]
  )
  const members = Math.max(0, data.total - data.guests)

  const refresh = async () => {
    setRefreshing(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/feedback?limit=200&offset=0', { cache: 'no-store' })
      if (!response.ok) throw new Error('refresh_failed')
      setData((await response.json()) as FeedbackOverview)
    } catch {
      setError('Could not refresh feedback. Try again.')
    } finally {
      setRefreshing(false)
    }
  }

  const saved = (updated: FeedbackRow) => {
    setData((current) => {
      const nextRows = current.rows.map((row) => (row.id === updated.id ? updated : row))
      return { ...current, rows: nextRows, statuses: countStatuses(nextRows) }
    })
    setEditingId(null)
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
        <div className="border-b border-white/10 px-4 py-4 sm:px-5">
          <h2 className="text-sm font-semibold text-white">Latest responses</h2>
          <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filter === 'all'
                  ? 'border-primary/60 bg-primary/15 text-primary'
                  : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
              }`}
            >
              All {data.rows.length}
            </button>
            {FEEDBACK_STATUSES.map((status) => {
              const count = statusCounts[status] ?? 0
              if (!count && filter !== status) return null
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilter(status)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    filter === status
                      ? 'border-primary/60 bg-primary/15 text-primary'
                      : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  {FEEDBACK_STATUS_META[status].en} {count}
                </button>
              )
            })}
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">
            {data.rows.length === 0
              ? 'No feedback yet. Share the site and check back.'
              : 'No responses with this status.'}
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {rows.map((row) => {
              const meta = statusMeta(row.status)
              return (
                <li key={row.id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold tabular-nums ${ratingTone(row.rating)}`}
                    >
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      {row.rating}/10
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 font-semibold ${meta.tone}`}>
                      {meta.en}
                    </span>
                    {row.is_public ? (
                      <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
                        Public
                      </span>
                    ) : null}
                    <span className="text-white/50">{formatDate(row.created_at)}</span>
                    <span className="text-white/30">·</span>
                    {row.is_guest ? (
                      <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-white/45">
                        Guest (legacy)
                      </span>
                    ) : (
                      <span className="flex min-w-0 items-center gap-1.5">
                        {row.avatar_url ? (
                          // Google/Supabase avatar; the image optimizer is disabled site-wide.
                          <img
                            src={row.avatar_url}
                            alt=""
                            className="h-5 w-5 rounded-full border border-white/10 object-cover"
                          />
                        ) : (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-white/70">
                            {(row.display_name?.[0] || 'M').toUpperCase()}
                          </span>
                        )}
                        <span className="max-w-[140px] truncate text-white/75">
                          {row.display_name || 'Member'}
                        </span>
                        {row.user_email ? (
                          <span className="hidden max-w-[180px] truncate text-white/35 sm:inline">
                            {row.user_email}
                          </span>
                        ) : null}
                      </span>
                    )}
                    {row.vote_count > 0 ? (
                      <span className="text-primary/80">{row.vote_count} votes</span>
                    ) : null}
                    <span className="ml-auto flex items-center gap-2">
                      {row.contact_email ? (
                        <span className="hidden max-w-[180px] truncate text-primary/80 sm:inline">
                          {row.contact_email}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setEditingId(editingId === row.id ? null : row.id)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/5"
                        aria-expanded={editingId === row.id}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        {editingId === row.id ? 'Close' : 'Triage'}
                      </button>
                    </span>
                  </div>

                  {row.page_path ? (
                    <p className="mt-1 truncate text-[11px] text-white/30">{row.page_path}</p>
                  ) : null}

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

                  {row.is_public && row.public_title ? (
                    <p className="mt-2 text-xs text-primary/80">
                      Public: {row.public_title}
                      {row.public_title_hi ? ` · ${row.public_title_hi}` : ''}
                      {row.release_id ? ` · ${row.release_id}` : ''}
                    </p>
                  ) : null}

                  {editingId === row.id ? (
                    <FeedbackRowEditor row={row} onSaved={saved} onCancel={() => setEditingId(null)} />
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
