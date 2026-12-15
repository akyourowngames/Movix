'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, Clock, Film, History as HistoryIcon, Trash2, Tv } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import { useLocalProfile, removeFromHistory, clearHistory, type MediaKind } from '@/hooks/useLocalProfile'
import { fetchLibrary, removeCloudHistoryItem, clearCloudHistory, type CloudLibrary } from '@/lib/cloud'
import { getImageUrl } from '@/lib/catalog'

interface Entry {
  key: string
  id: number
  type: MediaKind
  title: string
  poster: string | null
  at: number
  cloud: boolean
}

const keyOf = (type: MediaKind, id: number) => `${type}:${id}`

const relativeTime = (at: number): string => {
  const diff = Date.now() - at
  if (!Number.isFinite(at) || diff < 0) return 'Just now'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

const dayLabel = (at: number): string => {
  const date = new Date(at)
  const today = new Date()
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const diffDays = Math.round((startOf(today) - startOf(date)) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

const clockTime = (at: number): string =>
  new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

export default function HistoryClient() {
  const { user } = useAuth()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const { profile, ready } = useLocalProfile()
  const reduceMotion = useReducedMotion()

  const [cloud, setCloud] = useState<CloudLibrary | null>(null)
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(() => new Set())
  const [clearedAll, setClearedAll] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!user?.id) {
      setCloud(null)
      return
    }
    let cancelled = false
    fetchLibrary(user.id)
      .then((library) => {
        if (!cancelled) setCloud(library)
      })
      .catch(() => {
        if (!cancelled) setCloud(null)
      })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  useEffect(() => () => {
    if (confirmTimer.current) clearTimeout(confirmTimer.current)
  }, [])

  const entries = useMemo<Entry[]>(() => {
    if (!ready) return []
    const merged = new Map<string, Entry>()

    if (!clearedAll) {
      for (const row of cloud?.history ?? []) {
        const type: MediaKind = row.media_type === 'movie' ? 'movie' : 'tv'
        const key = keyOf(type, row.tmdb_id)
        merged.set(key, {
          key,
          id: row.tmdb_id,
          type,
          title: row.title || 'Untitled',
          poster: row.poster_path ?? null,
          at: Date.parse(row.watched_at),
          cloud: true,
        })
      }
      for (const item of profile.history) {
        const key = keyOf(item.type, item.id)
        const existing = merged.get(key)
        if (existing) {
          merged.set(key, { ...existing, at: Math.max(existing.at, item.at), poster: existing.poster ?? item.poster ?? null })
        } else {
          merged.set(key, {
            key,
            id: item.id,
            type: item.type,
            title: item.title || 'Untitled',
            poster: item.poster ?? null,
            at: item.at,
            cloud: false,
          })
        }
      }
    }

    return Array.from(merged.values())
      .filter((entry) => !removedKeys.has(entry.key))
      .sort((a, b) => b.at - a.at)
  }, [ready, cloud, profile.history, removedKeys, clearedAll])

  const groups = useMemo(() => {
    const buckets: Array<{ label: string; items: Entry[] }> = []
    for (const entry of entries) {
      const label = dayLabel(entry.at)
      const last = buckets[buckets.length - 1]
      if (last && last.label === label) last.items.push(entry)
      else buckets.push({ label, items: [entry] })
    }
    return buckets
  }, [entries])

  const handleRemove = useCallback(
    async (entry: Entry) => {
      setSyncError(null)
      setRemovedKeys((previous) => new Set(previous).add(entry.key))
      removeFromHistory(entry.id, entry.type)
      if (entry.cloud && user?.id) {
        const ok = await removeCloudHistoryItem(entry.type, entry.id)
        if (!ok) {
          setSyncError(l('Could not sync the removal — refresh and try again.', 'हटाना सिंक नहीं हुआ — रिफ्रेश करके फिर कोशिश करें।'))
        }
      }
    },
    [user?.id, l]
  )

  const handleClearAll = useCallback(async () => {
    if (!confirmClear) {
      setConfirmClear(true)
      if (confirmTimer.current) clearTimeout(confirmTimer.current)
      confirmTimer.current = setTimeout(() => setConfirmClear(false), 3500)
      return
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current)
    setConfirmClear(false)
    setSyncError(null)
    setClearedAll(true)
    clearHistory()
    if (user?.id) {
      const ok = await clearCloudHistory()
      if (!ok) {
        setSyncError(l('Could not clear the cloud history — try again.', 'क्लाउड इतिहास साफ नहीं हुआ — फिर कोशिश करें।'))
      }
    }
  }, [confirmClear, user?.id, l])

  const count = entries.length

  return (
    <main className="min-h-screen bg-background pb-24 pt-24">
      <div className="page-shell max-w-3xl">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {l('Back to profile', 'प्रोफ़ाइल पर वापस')}
        </Link>

        <header className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              <HistoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {l('Your trail', 'आपका सफ़र')}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
              {l('Watch history', 'देखने का इतिहास')}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {count > 0
                ? l(`${count} ${count === 1 ? 'title' : 'titles'} — remove anything you'd rather forget.`, `${count} टाइटल — कुछ भी हटा सकते हैं।`)
                : l('Everything you open shows up here.', 'आप जो भी खोलेंगे, यहां दिखेगा।')}
            </p>
          </div>
          {count > 0 && (
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                confirmClear
                  ? 'border-red-400/50 bg-red-400/15 text-red-200'
                  : 'border-white/15 text-white/80 hover:border-red-400/40 hover:text-red-200'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmClear ? l('Tap again to clear all', 'साफ़ करने के लिए फिर दबाएं') : l('Clear all', 'सब साफ़ करें')}
            </button>
          )}
        </header>

        {syncError && (
          <p role="alert" className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-2.5 text-xs text-amber-100/90">
            {syncError}
          </p>
        )}

        {!ready ? (
          <div className="mt-10 space-y-3" aria-busy="true">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
            ))}
          </div>
        ) : count === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-16 text-center">
            <Clock className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-display text-2xl text-foreground">{l('Nothing here yet', 'अभी कुछ नहीं')}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              {l('Open any movie or series and it lands here so you can pick up where you left off.', 'कोई भी मूवी या सीरीज़ खोलें — वह यहां आ जाएगी।')}
            </p>
            <Link
              href="/browse"
              className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-black transition-colors hover:bg-primary/90"
            >
              {l('Browse titles', 'टाइटल देखें')}
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-8">
            {groups.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {group.label}
                </h2>
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {group.items.map((entry) => (
                      <motion.li
                        key={entry.key}
                        layout={!reduceMotion}
                        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, x: -24, transition: { duration: 0.18 } }}
                        transition={{ duration: 0.22, ease: 'easeOut' }}
                        className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-card/60 p-3 transition-colors hover:border-white/15 hover:bg-card/80"
                      >
                        <Link
                          href={`/${entry.type}/${entry.id}`}
                          className="flex min-w-0 flex-1 items-center gap-4 focus-visible:outline-none"
                        >
                          <div className="relative h-[72px] w-12 shrink-0 overflow-hidden rounded-lg bg-white/5">
                            {entry.poster ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={getImageUrl(entry.poster, 'w342')}
                                alt={`${entry.title} poster`}
                                loading="lazy"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                {entry.type === 'tv' ? (
                                  <Tv className="h-5 w-5" aria-hidden="true" />
                                ) : (
                                  <Film className="h-5 w-5" aria-hidden="true" />
                                )}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                              {entry.title}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                              <span className="rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide">
                                {entry.type === 'movie' ? l('Movie', 'मूवी') : l('Series', 'सीरीज़')}
                              </span>
                              <span>{clockTime(entry.at)}</span>
                              <span>·</span>
                              <span>{relativeTime(entry.at)}</span>
                            </p>
                          </div>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleRemove(entry)}
                          aria-label={l(`Remove ${entry.title} from history`, `${entry.title} को इतिहास से हटाएं`)}
                          title={l('Remove from history', 'इतिहास से हटाएं')}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-red-400/15 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
