'use client'

import { useCallback, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  ChevronDown,
  Clock3,
  Film,
  Flame,
  Globe2,
  History as HistoryIcon,
  RefreshCw,
  Search,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { initializeSupabase } from '@/lib/supabase/client'

export interface ActivityUser {
  user_id: string
  display_name: string
  avatar_url: string | null
  joined_at: string
  division: number
  xp: number
  level: number
  current_streak: number
  longest_streak: number
  last_watch_date: string | null
  last_xp_at: string | null
  last_active_at: string
  watch_seconds_total: number
  watch_seconds_7d: number
  sessions_total: number
  sessions_7d: number
  titles_completed: number
  history_count: number
  resume_count: number
  countries?: Array<{
    country: string
    sessions: number
    last_seen?: string | null
  }>
  now_playing: {
    title?: string | null
    media_type?: string | null
    season?: number | null
    episode?: number | null
    verification?: string | null
    started_at?: string | null
  } | null
  recent: Array<{
    title?: string | null
    media_type?: string | null
    season?: number | null
    episode?: number | null
    started_at: string
    credited_seconds: number
    verification?: string | null
  }>
}

export interface ActivityPayload {
  generated_at: string
  summary: {
    total_users: number
    new_users_7d: number
    watching_now: number
    active_today: number
    total_watch_seconds: number
    watch_seconds_7d: number
    total_sessions: number
    total_xp: number
    countries?: Array<{
      country: string
      users: number
      sessions: number
    }>
  }
  users: ActivityUser[]
}

type FilterId = 'all' | 'live' | 'today' | 'active7d' | 'never'
type SortId = 'active' | 'watch' | 'xp'

const formatDuration = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds || 0))
  if (safe < 60) return `${safe}s`
  const minutes = Math.floor(safe / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours}h ${minutes % 60}m`
  const days = Math.floor(hours / 24)
  return `${days}d ${hours % 24}h`
}

const relativeTime = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const at = Date.parse(iso)
  if (!Number.isFinite(at)) return '—'
  const diff = Date.now() - at
  if (diff < 0) return 'just now'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const shortDate = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const at = Date.parse(iso)
  if (!Number.isFinite(at)) return '—'
  return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const sessionLabel = (entry: {
  title?: string | null
  media_type?: string | null
  season?: number | null
  episode?: number | null
}): string => {
  const base = entry.title || 'Untitled'
  if (entry.media_type === 'tv' && entry.season) {
    return `${base} · S${entry.season}E${entry.episode ?? 1}`
  }
  return base
}

const statCard =
  'rounded-2xl border border-white/10 bg-card/70 p-4 transition-colors hover:border-white/20'

const flagEmoji = (code: string | null | undefined): string => {
  const cc = (code || '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(cc)) return '🌐'
  return String.fromCodePoint(...[...cc].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65))
}

type RegionNames = { of: (code: string) => string | undefined }
let regionNames: RegionNames | null = null
try {
  const DisplayNames = (
    Intl as unknown as {
      DisplayNames?: new (locales: string[], options: { type: string }) => RegionNames
    }
  ).DisplayNames
  if (DisplayNames) regionNames = new DisplayNames(['en'], { type: 'region' })
} catch {
  regionNames = null
}

const countryName = (code: string | null | undefined): string => {
  const cc = (code || '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(cc)) return 'Unknown'
  try {
    return regionNames?.of(cc) || cc
  } catch {
    return cc
  }
}

export default function UsersActivityDashboard({ initial }: { initial: ActivityPayload }) {
  const reduce = useReducedMotion()
  const [data, setData] = useState<ActivityPayload>(initial)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FilterId>('all')
  const [sort, setSort] = useState<SortId>('active')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    setRefreshError(null)
    try {
      const supabase = await initializeSupabase()
      if (!supabase) throw new Error('not_configured')
      const { data: payload, error } = await supabase.rpc('admin_user_activity')
      if (error) throw new Error(error.message)
      setData(payload as unknown as ActivityPayload)
    } catch {
      setRefreshError('Refresh failed — try again.')
    } finally {
      setRefreshing(false)
    }
  }, [])

  const toggle = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const users = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = data.users.filter((user) => {
      if (needle && !user.display_name.toLowerCase().includes(needle)) return false
      if (filter === 'live') return Boolean(user.now_playing)
      if (filter === 'today') return user.last_watch_date === new Date().toISOString().slice(0, 10) || user.now_playing !== null || user.sessions_7d > 0 && relativeTime(user.last_active_at).endsWith('m ago')
      if (filter === 'active7d') return user.sessions_7d > 0 || user.xp > 0
      if (filter === 'never') return user.sessions_total === 0 && user.xp === 0
      return true
    })
    return filtered.sort((a, b) => {
      if (sort === 'watch') return b.watch_seconds_total - a.watch_seconds_total
      if (sort === 'xp') return b.xp - a.xp
      return Date.parse(b.last_active_at) - Date.parse(a.last_active_at)
    })
  }, [data.users, query, filter, sort])

  const summary = data.summary
  const countryRows = summary.countries ?? []
  const countryMax = Math.max(1, ...countryRows.map((row) => row.users))
  const cards = [
    { label: 'Users', value: String(summary.total_users), hint: `${summary.new_users_7d} new this week`, icon: Users, accent: 'text-primary' },
    { label: 'Watching now', value: String(summary.watching_now), hint: summary.watching_now > 0 ? 'live heartbeat' : 'quiet right now', icon: Activity, accent: summary.watching_now > 0 ? 'text-emerald-400' : 'text-muted-foreground', live: summary.watching_now > 0 },
    { label: 'Active today', value: String(summary.active_today), hint: 'watched today (IST)', icon: Flame, accent: 'text-accent' },
    { label: 'Watch time', value: formatDuration(summary.total_watch_seconds), hint: `${formatDuration(summary.watch_seconds_7d)} in last 7d`, icon: Clock3, accent: 'text-primary' },
    { label: 'Sessions', value: String(summary.total_sessions), hint: 'all-time watch sessions', icon: Film, accent: 'text-primary' },
    { label: 'Total XP', value: String(summary.total_xp), hint: 'across all accounts', icon: Zap, accent: 'text-primary' },
  ]

  const filters: Array<{ id: FilterId; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'live', label: 'Watching now' },
    { id: 'today', label: 'Active today' },
    { id: 'active7d', label: 'Engaged (7d / XP)' },
    { id: 'never', label: 'Never watched' },
  ]

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Owner tools</p>
          <h1 className="mt-2 font-display text-3xl font-bold md:text-4xl">User activity</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            What every account is doing — watch time, sessions, streaks and live playback. No emails,
            IPs or private auth data are shown.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      {refreshError && (
        <p role="alert" className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-2.5 text-xs text-amber-100/90">
          {refreshError}
        </p>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card, index) => (
          <motion.div
            key={card.label}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: index * 0.05, ease: 'easeOut' }}
            className={statCard}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {card.label}
              </span>
              <card.icon className={`h-4 w-4 ${card.accent}`} aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-white">
              {card.value}
              {card.live && (
                <span className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400 align-middle" aria-hidden="true" />
              )}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">{card.hint}</p>
          </motion.div>
        ))}
      </div>

      {countryRows.length > 0 && (
        <section className="mt-8 rounded-2xl border border-white/10 bg-card/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Users by country
            </h2>
            <span className="text-[11px] text-muted-foreground">
              registered accounts · from tracked sessions
            </span>
          </div>
          <ul className="mt-4 space-y-2.5">
            {countryRows.map((row) => (
              <li key={row.country} className="flex items-center gap-3">
                <span className="w-6 shrink-0 text-base leading-none" aria-hidden="true">
                  {flagEmoji(row.country)}
                </span>
                <span className="w-28 shrink-0 truncate text-xs font-medium text-white sm:w-40">
                  {countryName(row.country)}{' '}
                  <span className="text-muted-foreground">({row.country})</span>
                </span>
                <span className="relative h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-primary/70"
                    style={{ width: `${Math.max(4, (row.users / countryMax) * 100)}%` }}
                  />
                </span>
                <span className="w-28 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  <strong className="text-white">{row.users}</strong>{' '}
                  {row.users === 1 ? 'user' : 'users'}
                  <span className="hidden sm:inline"> · {row.sessions} sess</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <label className="relative min-w-52 flex-1 sm:max-w-xs">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search display names…"
            className="min-h-11 w-full rounded-full border border-white/15 bg-white/[0.04] pl-9 pr-4 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {filters.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setFilter(entry.id)}
              aria-pressed={filter === entry.id}
              className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors ${
                filter === entry.id
                  ? 'border-primary bg-primary text-black'
                  : 'border-white/15 text-white/75 hover:bg-white/10'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as SortId)}
          aria-label="Sort users"
          className="min-h-9 rounded-full border border-white/15 bg-zinc-900 px-3 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <option value="active">Sort: last active</option>
          <option value="watch">Sort: watch time</option>
          <option value="xp">Sort: XP</option>
        </select>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Showing {users.length} of {data.users.length} accounts · snapshot {relativeTime(data.generated_at)}
      </p>

      {users.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
          <p className="text-sm text-muted-foreground">No accounts match this filter.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {users.map((user, index) => {
            const open = expanded.has(user.user_id)
            const live = Boolean(user.now_playing)
            return (
              <motion.li
                key={user.user_id}
                layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index * 0.025, 0.25), ease: 'easeOut' }}
                className={`overflow-hidden rounded-2xl border bg-card/60 transition-colors ${
                  live ? 'border-emerald-400/30' : 'border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-start gap-4 p-4 sm:p-5">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-white/10">
                    {user.avatar_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={user.avatar_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center font-display text-lg font-bold text-white/70">
                        {user.display_name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    {live && (
                      <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-zinc-950 bg-emerald-400" aria-label="Watching now" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 basis-56">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="truncate font-semibold text-white">{user.display_name}</p>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Div {user.division}
                      </span>
                      {user.level > 1 && (
                        <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                          Lv {user.level}
                        </span>
                      )}
                      {user.current_streak > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          {user.current_streak}d
                        </span>
                      )}
                      {(user.countries?.length ?? 0) > 0 && user.countries && (
                        <span
                          title={user.countries
                            .map((entry) => `${countryName(entry.country)} · ${entry.sessions} sessions`)
                            .join('\n')}
                          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                        >
                          <span aria-hidden="true">{flagEmoji(user.countries[0].country)}</span>
                          {countryName(user.countries[0].country)}
                          {user.countries.length > 1 && (
                            <span className="text-white/40">+{user.countries.length - 1}</span>
                          )}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Joined {shortDate(user.joined_at)} · last active {relativeTime(user.last_active_at)}
                    </p>
                    {live && user.now_playing && (
                      <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
                        Watching {sessionLabel(user.now_playing)} · {user.now_playing.verification === 'iframe_presence' ? 'embed' : 'verified'}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Watch time</p>
                      <p className="font-semibold tabular-nums text-white">{formatDuration(user.watch_seconds_total)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">7d watch</p>
                      <p className="font-semibold tabular-nums text-white">{formatDuration(user.watch_seconds_7d)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Sessions</p>
                      <p className="font-semibold tabular-nums text-white">
                        {user.sessions_total}
                        <span className="text-muted-foreground"> · {user.sessions_7d} in 7d</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">XP</p>
                      <p className="font-semibold tabular-nums text-white">{user.xp}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Completed</p>
                      <p className="font-semibold tabular-nums text-white">{user.titles_completed}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Resumes</p>
                      <p className="font-semibold tabular-nums text-white">{user.resume_count}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggle(user.user_id)}
                    aria-expanded={open}
                    aria-label={`${open ? 'Hide' : 'Show'} activity for ${user.display_name}`}
                    className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      key="details"
                      initial={reduce ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduce ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                      className="overflow-hidden border-t border-white/[0.06]"
                    >
                      <div className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
                        <div>
                          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            <HistoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            Recent activity
                          </h3>
                          {user.recent.length === 0 ? (
                            <p className="mt-3 text-xs text-muted-foreground">No watch sessions yet.</p>
                          ) : (
                            <ul className="mt-3 space-y-2">
                              {user.recent.map((entry, entryIndex) => (
                                <li
                                  key={`${entry.started_at}-${entryIndex}`}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-white/90">{sessionLabel(entry)}</p>
                                    <p className="text-muted-foreground">
                                      {relativeTime(entry.started_at)} · {formatDuration(entry.credited_seconds)} credited
                                    </p>
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                      entry.verification === 'iframe_presence'
                                        ? 'border-amber-400/25 bg-amber-400/10 text-amber-200'
                                        : 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
                                    }`}
                                  >
                                    {entry.verification === 'iframe_presence' ? 'embed' : 'verified'}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div>
                          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                            Profile details
                          </h3>
                          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                            <div>
                              <dt className="text-muted-foreground">Longest streak</dt>
                              <dd className="font-semibold tabular-nums text-white">{user.longest_streak}d</dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">Last watch day</dt>
                              <dd className="font-semibold text-white">{user.last_watch_date ?? '—'}</dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">History entries</dt>
                              <dd className="font-semibold tabular-nums text-white">{user.history_count}</dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">Last XP earned</dt>
                              <dd className="font-semibold text-white">{relativeTime(user.last_xp_at)}</dd>
                            </div>
                          </dl>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
