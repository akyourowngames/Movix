'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import { initializeSupabase } from '@/lib/supabase/client'

export interface PlanRow {
  id: string
  name: string
  name_hi: string
  price_inr: number
  annual_price_inr: number
  duration_days: number
  tagline: string
  tagline_hi: string
  features: string[]
  sort_order: number
  is_active: boolean
}

export interface PlanStats {
  active_total: number
  expiring_7d: number
  plans: Record<string, number>
}

export interface PlanUser {
  id: string
  email: string
  display_name: string | null
  avatar_url: string | null
  created_at: string
  plan_id: string | null
  plan_name: string | null
  plan_expires_at: string | null
  plan_active: boolean
}

export interface PlanHolder {
  user_id: string
  email: string
  display_name: string | null
  avatar_url: string | null
  plan_id: string
  plan_name: string | null
  expires_at: string
  granted_at: string
  source: string
  note: string | null
}

interface Props {
  initialPlans: PlanRow[]
  initialStats: PlanStats
  initialHolders: PlanHolder[]
}

const formatDate = (value: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

const formatPrice = (value: number) => (value === 0 ? 'Free' : `₹${value.toLocaleString('en-IN')}`)

const fieldClass =
  'min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white placeholder:text-white/35 focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/30'

export default function AdminPlansClient({
  initialPlans,
  initialStats,
  initialHolders,
}: Props) {
  const [plans] = useState<PlanRow[]>(initialPlans)
  const [stats, setStats] = useState<PlanStats>(initialStats)
  const [holders, setHolders] = useState<PlanHolder[]>(initialHolders)

  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<PlanUser[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedUser, setSelectedUser] = useState<PlanUser | null>(null)
  const [selectedPlan, setSelectedPlan] = useState(initialPlans[0]?.id ?? 'free')
  const [days, setDays] = useState('30')
  const [note, setNote] = useState('')

  const [busy, setBusy] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runSearch = useCallback(async (value: string) => {
    setSearching(true)
    setError(null)
    try {
      const supabase = await initializeSupabase()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error: rpcError } = await supabase.rpc('admin_plan_users', {
        p_query: value.trim() || null,
        p_limit: 20,
      })
      if (rpcError) throw new Error(rpcError.message)
      const rows = ((data as { users?: PlanUser[] } | null)?.users ?? []) as PlanUser[]
      setUsers(rows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.')
    } finally {
      setSearching(false)
    }
  }, [])

  const refreshOverview = useCallback(async () => {
    try {
      const supabase = await initializeSupabase()
      if (!supabase) return
      const [statsRes, holdersRes] = await Promise.all([
        supabase.rpc('admin_plan_stats'),
        supabase.rpc('admin_plan_holders', { p_limit: 100 }),
      ])
      if (statsRes.data) setStats(statsRes.data as unknown as PlanStats)
      if (holdersRes.data) {
        setHolders(
          ((holdersRes.data as { holders?: PlanHolder[] } | null)?.holders ?? []) as PlanHolder[]
        )
      }
    } catch {
      // overview is best effort; the grant result is still reported
    }
  }, [])

  useEffect(() => {
    void runSearch('')
  }, [runSearch])

  const handleGrant = async () => {
    if (!selectedUser) {
      setError('Pick an account first.')
      return
    }
    const parsedDays = Number.parseInt(days, 10)
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 3650) {
      setError('Days must be between 1 and 3650.')
      return
    }

    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const supabase = await initializeSupabase()
      if (!supabase) throw new Error('Supabase is not configured.')

      const { data, error: rpcError } = await supabase.rpc('admin_plan_grant', {
        p_user_id: selectedUser.id,
        p_plan_id: selectedPlan,
        p_days: parsedDays,
        p_note: note.trim() || null,
      })
      if (rpcError) throw new Error(rpcError.message)

      const payload = data as {
        email?: string
        plan_name?: string
        expires_at?: string
      } | null
      setMessage(
        `${payload?.email ?? selectedUser.email} now has ${
          payload?.plan_name ?? selectedPlan
        } until ${formatDate(payload?.expires_at ?? null)}.`
      )
      setNote('')
      await Promise.all([refreshOverview(), runSearch(query)])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not grant the plan.')
    } finally {
      setBusy(false)
    }
  }

  const handleRevoke = async (holder: PlanHolder) => {
    if (!window.confirm(`Remove ${holder.plan_name ?? holder.plan_id} from ${holder.email}?`)) {
      return
    }
    setRevokingId(holder.user_id)
    setError(null)
    setMessage(null)
    try {
      const supabase = await initializeSupabase()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error: rpcError } = await supabase.rpc('admin_plan_revoke', {
        p_user_id: holder.user_id,
      })
      if (rpcError) throw new Error(rpcError.message)
      setMessage(`Plan removed from ${holder.email}.`)
      await Promise.all([refreshOverview(), runSearch(query)])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke the plan.')
    } finally {
      setRevokingId(null)
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow text-primary">Owner tools</p>
        <h1 className="font-display text-3xl font-bold md:text-4xl">Plans</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Every title is free to watch. Plans sell devices, quality, downloads and perks. Grant a
          plan to any account below — grants are logged and expire automatically.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Active members</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">{stats.active_total}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Expiring in 7 days</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">{stats.expiring_7d}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Free members</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {stats.plans?.free ?? 0}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const count = stats.plans?.[plan.id] ?? 0
          const active = plan.id === selectedPlan
          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-5 transition-colors ${
                active ? 'border-primary/40 bg-primary/[0.06]' : 'border-white/10 bg-card'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-lg font-semibold">{plan.name}</p>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                  {count} active
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{plan.tagline}</p>
              <p className="mt-3 text-sm font-semibold tabular-nums">
                {formatPrice(plan.price_inr)}
                {plan.price_inr > 0 && <span className="text-muted-foreground">/month</span>}
              </p>
              {plan.annual_price_inr > 0 && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  or {formatPrice(plan.annual_price_inr)}/year
                </p>
              )}
              <ul className="mt-3 space-y-1 text-[11px] leading-4 text-muted-foreground">
                {plan.features.map((feature) => (
                  <li key={feature}>· {feature}</li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      <section className="rounded-2xl border border-white/10 bg-card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Gift aria-hidden="true" className="h-5 w-5 text-primary" />
          <h2 className="font-display text-xl font-semibold">Grant a plan</h2>
        </div>

        {(error || message) && (
          <div className="mt-4 space-y-2">
            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-950/30 p-3 text-sm text-red-100"
              >
                <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            )}
            {message && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/30 p-3 text-sm text-emerald-100"
              >
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                {message}
              </p>
            )}
          </div>
        )}

        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault()
            void runSearch(query)
          }}
        >
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by email or display name"
              className={`${fieldClass} pl-9`}
              aria-label="Search accounts"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 disabled:opacity-60"
          >
            {searching ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <Search aria-hidden="true" className="h-4 w-4" />
            )}
            Search
          </button>
        </form>

        <div className="mt-4">
          <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">
            {query.trim() ? 'Results' : 'Recent accounts'}
          </p>
          {users.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-muted-foreground">
              {searching ? 'Searching…' : 'No accounts found.'}
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {users.map((user) => {
                const selected = selectedUser?.id === user.id
                const label = user.display_name || user.email.split('@')[0]
                return (
                  <li key={user.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedUser(user)}
                      aria-pressed={selected}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                        selected
                          ? 'border-primary/50 bg-primary/10'
                          : 'border-white/10 bg-black/20 hover:bg-white/5'
                      }`}
                    >
                      {user.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.avatar_url}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-full border border-white/10 object-cover"
                        />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                          {(label[0] ?? '?').toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{label}</p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </div>
                      {user.plan_active && user.plan_name ? (
                        <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          {user.plan_name}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Free
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {selectedUser && (
          <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm text-white/85">
              Grant to <span className="font-semibold">{selectedUser.display_name || selectedUser.email}</span>
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {plans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlan(plan.id)}
                  aria-pressed={selectedPlan === plan.id}
                  className={`rounded-xl border px-3 py-2 text-left text-sm transition-colors ${
                    selectedPlan === plan.id
                      ? 'border-primary/50 bg-primary/10 text-white'
                      : 'border-white/10 text-white/75 hover:bg-white/5'
                  }`}
                >
                  <span className="block font-semibold">{plan.name}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {plan.price_inr === 0 ? 'Free' : `₹${plan.price_inr}/mo`}
                    {plan.annual_price_inr > 0 ? ` · ₹${plan.annual_price_inr}/yr` : ''}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr]">
              <label className="text-xs text-muted-foreground">
                Days
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={days}
                  onChange={(event) => setDays(event.target.value)}
                  className={`${fieldClass} mt-1`}
                />
              </label>
              <label className="text-xs text-muted-foreground">
                Note (optional)
                <input
                  type="text"
                  maxLength={300}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g. friend, 1 year promo"
                  className={`${fieldClass} mt-1`}
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => void handleGrant()}
              disabled={busy}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-black transition-colors hover:bg-primary/90 disabled:opacity-60 sm:w-auto"
            >
              {busy ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <Gift aria-hidden="true" className="h-4 w-4" />
              )}
              Grant {plans.find((plan) => plan.id === selectedPlan)?.name ?? 'plan'}
            </button>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users aria-hidden="true" className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl font-semibold">Active members</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshOverview()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-medium text-white/75 transition-colors hover:bg-white/10"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {holders.length === 0 ? (
          <p className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-muted-foreground">
            No active plans yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-white/5">
            {holders.map((holder) => (
              <li key={holder.user_id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {holder.display_name || holder.email}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{holder.email}</p>
                  {holder.note && (
                    <p className="truncate text-[11px] text-white/40">Note: {holder.note}</p>
                  )}
                </div>
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {holder.plan_name ?? holder.plan_id}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  until {formatDate(holder.expires_at)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRevoke(holder)}
                  disabled={revokingId === holder.user_id}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-400/30 px-3 text-xs font-medium text-red-200 transition-colors hover:bg-red-400/10 disabled:opacity-60"
                  aria-label={`Revoke plan from ${holder.email}`}
                >
                  {revokingId === holder.user_id ? (
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
