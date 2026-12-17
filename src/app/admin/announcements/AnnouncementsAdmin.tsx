'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Eye,
  Loader2,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import NoticeModal from '@/components/NoticeModal'
import { initializeSupabase } from '@/lib/supabase/client'
import {
  normalizeAnnouncementAdminCreate,
  normalizeAnnouncementAdminUpdate,
  parseAdminAnnouncements,
  parseAdminUsers,
  type AnnouncementAdminRow,
  type AnnouncementAdminUser,
} from '@/lib/announcements'

interface Props {
  initialItems: AnnouncementAdminRow[]
  initialUsers: AnnouncementAdminUser[]
  adminEmail: string
}

type EditorMode = 'create' | 'edit'

interface Draft {
  title: string
  title_hi: string
  body: string
  body_hi: string
  audience: 'all' | 'users'
  user_ids: string[]
  pinned: boolean
  starts_at: string
  ends_at: string
  bump_version: boolean
}

const emptyDraft = (): Draft => ({
  title: '',
  title_hi: '',
  body: '',
  body_hi: '',
  audience: 'all',
  user_ids: [],
  pinned: false,
  starts_at: '',
  ends_at: '',
  bump_version: false,
})

const PAD = (value: number) => String(value).padStart(2, '0')

const toLocalDateTime = (iso: string | null | undefined): string => {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${PAD(date.getMonth() + 1)}-${PAD(date.getDate())}T${PAD(
    date.getHours()
  )}:${PAD(date.getMinutes())}`
}

const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

type RowStatus = 'active' | 'scheduled' | 'ended'

const rowStatus = (row: AnnouncementAdminRow): RowStatus => {
  const now = Date.now()
  const starts = Date.parse(row.starts_at)
  if (Number.isFinite(starts) && starts > now) return 'scheduled'
  const ends = row.ends_at ? Date.parse(row.ends_at) : NaN
  if (Number.isFinite(ends) && ends <= now) return 'ended'
  return 'active'
}

const STATUS_STYLES: Record<RowStatus, string> = {
  active: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  scheduled: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  ended: 'border-white/10 bg-white/[0.04] text-white/50',
}

const STATUS_LABELS: Record<RowStatus, string> = {
  active: 'Active',
  scheduled: 'Scheduled',
  ended: 'Ended',
}

const audienceLabel = (row: AnnouncementAdminRow): string =>
  row.audience === 'all'
    ? `Everyone · ${row.total_users}`
    : `${row.target_count} selected`

const initialsFor = (user: AnnouncementAdminUser): string => {
  const label = (user.display_name || user.email || '?').trim()
  return label.slice(0, 2).toUpperCase()
}

const FIELD =
  'min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white placeholder:text-white/35 transition-colors focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60'

const describeError = (code: string | undefined): string => {
  switch (code) {
    case 'invalid_title':
      return 'Add a title of at least 4 characters.'
    case 'invalid_body':
      return 'Add a message (at least 1 character).'
    case 'invalid_audience':
      return 'Choose “Everyone” or “Specific accounts”.'
    case 'invalid_user_ids':
      return 'Pick between 1 and 500 existing accounts, or switch to “Everyone”.'
    case 'unknown_user_ids':
      return 'One or more accounts no longer exist. Refresh and pick again.'
    case 'invalid_window':
      return 'The end time must be after the start time.'
    case 'invalid_start':
    case 'invalid_end':
      return 'Check the start/end date and time.'
    case 'forbidden':
      return 'You do not have admin access to post announcements.'
    case 'unauthorized':
      return 'Please sign in again as an admin.'
    case 'not_found':
      return 'That announcement no longer exists. Refresh the list.'
    case 'announcements_unavailable':
      return 'Announcements are not available right now. Try again shortly.'
    case 'not_configured':
      return 'Supabase is not configured for this deployment.'
    default:
      return 'Something went wrong. Check your connection and try again.'
  }
}

export default function AnnouncementsAdmin({
  initialItems,
  initialUsers,
  adminEmail,
}: Props) {
  const toast = useToast()
  const reduceMotion = useReducedMotion()
  const [items, setItems] = useState<AnnouncementAdminRow[]>(initialItems)
  const [users, setUsers] = useState<AnnouncementAdminUser[]>(initialUsers)
  const [selected, setSelected] = useState<Record<string, AnnouncementAdminUser>>({})
  const [mode, setMode] = useState<EditorMode | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<AnnouncementAdminRow | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)

  const composerRef = useRef<HTMLElement>(null)
  const searchSeq = useRef(0)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const runSearch = useCallback(async (value: string) => {
    const seq = ++searchSeq.current
    setSearching(true)
    try {
      const supabase = await initializeSupabase()
      if (!supabase) throw new Error('not_configured')
      const { data, error: rpcError } = await supabase.rpc('announcement_user_search', {
        p_query: value.trim() || null,
        p_limit: 50,
      })
      if (rpcError) throw rpcError
      if (seq !== searchSeq.current) return
      setUsers(parseAdminUsers(data))
    } catch {
      if (seq === searchSeq.current) setError('Could not load accounts. Try again.')
    } finally {
      if (seq === searchSeq.current) setSearching(false)
    }
  }, [])

  const onQueryChange = (value: string) => {
    setQuery(value)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => void runSearch(value), 280)
  }

  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    },
    []
  )

  const resolveUsers = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return
    try {
      const supabase = await initializeSupabase()
      if (!supabase) return
      const { data, error: rpcError } = await supabase.rpc('announcement_users_by_ids', {
        p_ids: ids,
      })
      if (rpcError) return
      const resolved = parseAdminUsers(data)
      if (resolved.length === 0) return
      setSelected((prev) => {
        const next = { ...prev }
        for (const user of resolved) next[user.id] = user
        return next
      })
    } catch {
      // Chips fall back to the shortened id; not worth an error banner.
    }
  }, [])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/announcements', { cache: 'no-store' })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        setError(describeError(payload?.error ?? 'refresh_failed'))
        return
      }
      setItems(parseAdminAnnouncements(payload))
    } catch {
      setError('Could not refresh announcements. Showing the last list.')
    } finally {
      setRefreshing(false)
    }
  }, [])

  const startCreate = () => {
    setMode('create')
    setEditingId(null)
    setDraft(emptyDraft())
    setQuery('')
    setError(null)
  }

  const startEdit = (row: AnnouncementAdminRow) => {
    const ids = row.user_ids ?? []
    setMode('edit')
    setEditingId(row.id)
    setDraft({
      title: row.title,
      title_hi: row.title_hi ?? '',
      body: row.body,
      body_hi: row.body_hi ?? '',
      audience: row.audience === 'all' ? 'all' : 'users',
      user_ids: ids,
      pinned: Boolean(row.pinned),
      starts_at: toLocalDateTime(row.starts_at),
      ends_at: toLocalDateTime(row.ends_at),
      bump_version: false,
    })
    setSelected((prev) => {
      const next = { ...prev }
      for (const id of ids) {
        if (next[id]) continue
        next[id] =
          users.find((user) => user.id === id) ??
          initialUsers.find((user) => user.id === id) ?? {
            id,
            email: `${id.slice(0, 8)}…`,
            display_name: null,
            avatar_url: null,
            created_at: '',
          }
      }
      return next
    })
    void resolveUsers(ids)
    setError(null)
  }

  const cancel = () => {
    setMode(null)
    setEditingId(null)
    setPreviewOpen(false)
    setError(null)
  }

  const toggleUser = (user: AnnouncementAdminUser) => {
    if (draft.user_ids.includes(user.id)) {
      setDraft((current) => ({
        ...current,
        user_ids: current.user_ids.filter((value) => value !== user.id),
      }))
      return
    }
    if (draft.user_ids.length >= 500) {
      setError('You can target up to 500 accounts per announcement.')
      return
    }
    setSelected((prev) => ({ ...prev, [user.id]: user }))
    setDraft((current) => ({ ...current, user_ids: [...current.user_ids, user.id] }))
  }

  const removeTarget = (id: string) => {
    setDraft((current) => ({
      ...current,
      user_ids: current.user_ids.filter((value) => value !== id),
    }))
  }

  const submit = async () => {
    if (busy) return
    setError(null)
    const payload: Record<string, unknown> = {
      title: draft.title,
      title_hi: draft.title_hi || null,
      body: draft.body,
      body_hi: draft.body_hi || null,
      audience: draft.audience,
      user_ids: draft.audience === 'users' ? draft.user_ids : [],
      pinned: draft.pinned,
      starts_at: draft.starts_at || null,
      ends_at: draft.ends_at || null,
    }
    if (mode === 'edit' && editingId !== null) {
      payload.id = editingId
      payload.bump_version = draft.bump_version
    }

    const normalized =
      mode === 'edit'
        ? normalizeAnnouncementAdminUpdate(payload)
        : normalizeAnnouncementAdminCreate(payload)
    if (!normalized.ok) {
      setError(describeError(normalized.error))
      return
    }

    setBusy(true)
    try {
      const response = await fetch('/api/admin/announcements', {
        method: mode === 'edit' ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setError(describeError(result?.error ?? 'save_failed'))
        return
      }
      const scheduled =
        Boolean(draft.starts_at) && new Date(draft.starts_at).getTime() > Date.now()
      toast({
        title:
          mode === 'edit'
            ? 'Announcement updated'
            : scheduled
              ? 'Announcement scheduled'
              : 'Announcement posted',
        description:
          mode === 'edit'
            ? draft.bump_version
              ? 'Saved and re-notified — people who already read it will see it again.'
              : 'Saved. Use Re-post to show it to people who already dismissed it.'
            : scheduled
              ? 'It will open for the selected audience at the scheduled time.'
              : 'It is live now for the selected audience.',
        tone: 'success',
      })
      cancel()
      await refresh()
    } catch {
      setError('Could not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!pendingDelete || busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/announcements', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pendingDelete.id }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setError(describeError(result?.error ?? 'delete_failed'))
        setPendingDelete(null)
        return
      }
      const deletedId = pendingDelete.id
      toast({ title: 'Announcement deleted', tone: 'success' })
      setItems((current) => current.filter((item) => item.id !== deletedId))
      if (expandedId === deletedId) setExpandedId(null)
      if (editingId === deletedId) cancel()
      setPendingDelete(null)
    } catch {
      setError('Could not delete. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const renotify = async (row: AnnouncementAdminRow) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/announcements', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: row.id,
          title: row.title,
          title_hi: row.title_hi,
          body: row.body,
          body_hi: row.body_hi,
          audience: row.audience,
          user_ids: row.user_ids ?? [],
          pinned: row.pinned,
          starts_at: toLocalDateTime(row.starts_at),
          ends_at: toLocalDateTime(row.ends_at),
          bump_version: true,
        }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setError(describeError(result?.error ?? 'update_failed'))
        return
      }
      toast({
        title: 'Announcement re-posted',
        description: 'People who already dismissed it will see it again.',
        tone: 'success',
      })
      await refresh()
    } catch {
      setError('Could not re-post. Try again.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!mode) return
    const frame = window.requestAnimationFrame(() => {
      composerRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'nearest',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [mode, editingId, reduceMotion])

  const targetUsers = useMemo(
    () =>
      draft.user_ids
        .map((id) => selected[id])
        .filter((user): user is AnnouncementAdminUser => Boolean(user)),
    [draft.user_ids, selected]
  )

  const statusCounts = useMemo(
    () =>
      items.reduce(
        (acc, row) => {
          acc[rowStatus(row)] += 1
          return acc
        },
        { active: 0, scheduled: 0, ended: 0 } as Record<RowStatus, number>
      ),
    [items]
  )

  const previewTitle = draft.title.trim() || 'Announcement preview'

  return (
    <div className="space-y-6">
      <motion.header
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <span className="mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Megaphone className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Owner tools
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold md:text-4xl">Announcements</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Signed in as {adminEmail}. Write a notice, pick who should see it, and it opens in
              the same modal fans see for new releases.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New announcement
          </button>
        </div>
      </motion.header>

      <AnimatePresence initial={false}>
        {error ? (
          <motion.div
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-950/30 p-3 text-sm text-red-100"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-red-100/60 transition-colors hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {mode ? (
          <motion.section
            key="composer"
            ref={composerRef}
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="scroll-mt-24 rounded-2xl border border-primary/25 bg-gradient-to-b from-primary/[0.07] via-card to-card p-5 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  {mode === 'edit' && editingId !== null
                    ? `Edit announcement #${editingId}`
                    : 'New announcement'}
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Plain text with blank lines between paragraphs. Hindi text is optional and shown
                  to Hindi-language visitors.
                </p>
              </div>
              <button
                type="button"
                onClick={cancel}
                disabled={busy}
                aria-label="Close composer"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/70 transition-colors hover:bg-white/5 disabled:opacity-60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-white/60">
                Title (English)
                <input
                  value={draft.title}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title: event.target.value }))
                  }
                  maxLength={120}
                  placeholder="e.g. Season 3 is streaming now"
                  className={`${FIELD} mt-1`}
                />
              </label>
              <label className="block text-xs text-white/60">
                Title (Hindi, optional)
                <input
                  value={draft.title_hi}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title_hi: event.target.value }))
                  }
                  maxLength={120}
                  placeholder="हिंदी शीर्षक (वैकल्पिक)"
                  className={`${FIELD} mt-1`}
                />
              </label>
              <label className="block text-xs text-white/60 sm:col-span-2">
                <span className="flex items-center justify-between">
                  <span>Message (English)</span>
                  <span className="tabular-nums text-white/35">{draft.body.length}/4000</span>
                </span>
                <textarea
                  value={draft.body}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, body: event.target.value }))
                  }
                  maxLength={4000}
                  rows={5}
                  placeholder="Say what you want to announce. Leave a blank line between paragraphs."
                  className={`${FIELD} mt-1 resize-y py-2`}
                />
              </label>
              <label className="block text-xs text-white/60 sm:col-span-2">
                Message (Hindi, optional)
                <textarea
                  value={draft.body_hi}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, body_hi: event.target.value }))
                  }
                  maxLength={4000}
                  rows={3}
                  placeholder="हिंदी संदेश (वैकल्पिक)"
                  className={`${FIELD} mt-1 resize-y py-2`}
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <span className="block text-xs text-white/60">Audience</span>
                <div
                  role="group"
                  aria-label="Audience"
                  className="mt-1 inline-flex rounded-xl border border-white/10 bg-black/30 p-1"
                >
                  {(['all', 'users'] as const).map((option) => {
                    const isActive = draft.audience === option
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() =>
                          setDraft((current) => ({
                            ...current,
                            audience: option,
                            user_ids: option === 'all' ? [] : current.user_ids,
                          }))
                        }
                        className={`relative inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isActive ? 'text-black' : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {isActive ? (
                          <motion.span
                            layoutId="announcement-audience-pill"
                            className="absolute inset-0 rounded-lg bg-primary"
                            transition={
                              reduceMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 420, damping: 34 }
                            }
                          />
                        ) : null}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          {option === 'all' ? (
                            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {option === 'all' ? 'Everyone' : 'Specific accounts'}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[11px] leading-4 text-white/40">
                  {draft.audience === 'all'
                    ? 'Every signed-in account sees this once.'
                    : 'Only the accounts you pick below see this.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs text-white/60">
                  Start
                  <input
                    type="datetime-local"
                    value={draft.starts_at}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, starts_at: event.target.value }))
                    }
                    className={`${FIELD} mt-1 px-2`}
                  />
                </label>
                <label className="block text-xs text-white/60">
                  End (optional)
                  <input
                    type="datetime-local"
                    value={draft.ends_at}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, ends_at: event.target.value }))
                    }
                    className={`${FIELD} mt-1 px-2`}
                  />
                </label>
                <p className="col-span-2 flex items-center gap-1.5 text-[11px] leading-4 text-white/40">
                  <Clock3 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Leave Start empty to publish immediately.
                </p>
              </div>
            </div>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-sm text-white/75">
              <input
                type="checkbox"
                checked={draft.pinned}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, pinned: event.target.checked }))
                }
                className="h-4 w-4 accent-primary"
              />
              <Pin className="h-3.5 w-3.5 text-primary/80" aria-hidden="true" />
              Pin to top
              <span className="text-xs text-muted-foreground">· opens before other notices</span>
            </label>

            {mode === 'edit' ? (
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-white/75">
                <input
                  type="checkbox"
                  checked={draft.bump_version}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, bump_version: event.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 accent-primary"
                />
                <span>
                  <span className="block font-medium text-white">
                    Re-notify people who already dismissed it
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    Bumps the version so everyone in the audience sees the updated notice once.
                  </span>
                </span>
              </label>
            ) : null}

            {draft.audience === 'users' ? (
              <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      value={query}
                      onChange={(event) => onQueryChange(event.target.value)}
                      placeholder="Search by email or display name"
                      className={`${FIELD} pl-9`}
                      aria-label="Search users to target"
                    />
                  </div>
                  <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs tabular-nums text-white/60">
                    {draft.user_ids.length} / 500 selected
                  </span>
                </div>

                <div className="mt-3 max-h-64 overflow-y-auto pr-1">
                  {searching ? (
                    <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Searching…
                    </p>
                  ) : users.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      No accounts match{query.trim() ? ` “${query.trim()}”` : ''}.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {users.map((user) => {
                        const isSelected = draft.user_ids.includes(user.id)
                        const label = user.display_name || user.email.split('@')[0]
                        return (
                          <li key={user.id}>
                            <button
                              type="button"
                              onClick={() => toggleUser(user)}
                              aria-pressed={isSelected}
                              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                                isSelected
                                  ? 'border-primary/50 bg-primary/10'
                                  : 'border-white/10 hover:bg-white/5'
                              }`}
                            >
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                                  isSelected
                                    ? 'bg-primary text-black'
                                    : 'bg-primary/10 text-primary'
                                }`}
                                aria-hidden="true"
                              >
                                {initialsFor(user)}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-white">
                                  {label}
                                </span>
                                <span className="block truncate text-xs text-white/45">
                                  {user.email}
                                </span>
                              </span>
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                                  isSelected
                                    ? 'border-primary bg-primary text-black'
                                    : 'border-white/20'
                                }`}
                                aria-hidden="true"
                              >
                                {isSelected ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>

                {targetUsers.length > 0 ? (
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">
                      Selected
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <AnimatePresence initial={false}>
                        {targetUsers.map((user) => (
                          <motion.button
                            key={user.id}
                            type="button"
                            layout
                            initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.9 }}
                            transition={{ duration: 0.15 }}
                            onClick={() => removeTarget(user.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary transition-colors hover:border-primary/60 hover:bg-primary/20"
                          >
                            {user.display_name || user.email.split('@')[0]}
                            <X className="h-3 w-3" aria-hidden="true" />
                          </motion.button>
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : mode === 'edit' ? (
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                {mode === 'edit' ? 'Save changes' : 'Post announcement'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                disabled={busy}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-medium text-white transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                Preview modal
              </button>
              <button
                type="button"
                onClick={cancel}
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-4 text-sm font-medium text-white/75 transition-colors hover:bg-white/5 disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-white">Past announcements</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Newest first. Re-posting bumps the version so people who already saw it see it
              again.
            </p>
          </div>
          {items.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-emerald-200">
                {statusCounts.active} active
              </span>
              {statusCounts.scheduled > 0 ? (
                <span className="rounded-full border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 text-sky-200">
                  {statusCounts.scheduled} scheduled
                </span>
              ) : null}
              {statusCounts.ended > 0 ? (
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-white/50">
                  {statusCounts.ended} ended
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-primary">
              <Megaphone className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-white">No announcements yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Post your first notice and it will open in the release-notes modal.
              </p>
            </div>
            <button
              type="button"
              onClick={startCreate}
              className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary/40 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New announcement
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {items.map((row) => {
              const expanded = expandedId === row.id
              const status = rowStatus(row)
              return (
                <motion.li
                  key={row.id}
                  layout={!reduceMotion}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="px-4 py-4 sm:px-5"
                >
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${STATUS_STYLES[status]}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              status === 'active'
                                ? 'animate-pulse bg-emerald-300'
                                : status === 'scheduled'
                                  ? 'bg-sky-300'
                                  : 'bg-white/40'
                            }`}
                            aria-hidden="true"
                          />
                          {STATUS_LABELS[status]}
                        </span>
                        {row.pinned ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                            <Pin className="h-3 w-3" aria-hidden="true" />
                            Pinned
                          </span>
                        ) : null}
                        <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-white/60">
                          {audienceLabel(row)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-white/40">
                          <Clock3 className="h-3 w-3" aria-hidden="true" />
                          {formatDateTime(row.starts_at)}
                          {row.ends_at ? ` → ${formatDateTime(row.ends_at)}` : ' → no end'}
                        </span>
                        {row.version > 1 ? (
                          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-semibold text-amber-200">
                            v{row.version}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 truncate font-display text-lg font-semibold text-white">
                        {row.title}
                      </p>
                      {row.title_hi ? (
                        <p className="truncate text-xs text-white/50">{row.title_hi}</p>
                      ) : null}

                      <AnimatePresence initial={false}>
                        {expanded ? (
                          <motion.div
                            key="body"
                            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-2 border-l-2 border-white/10 py-1 pl-3 pr-1">
                              {row.body.split(/\n{2,}/).map((paragraph, index) => (
                                <p
                                  key={index}
                                  className="whitespace-pre-line text-sm leading-6 text-white/75"
                                >
                                  {paragraph}
                                </p>
                              ))}
                              {row.body_hi ? (
                                <div className="space-y-2 border-l-2 border-primary/30 pl-3 pt-1">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
                                    Hindi
                                  </p>
                                  {row.body_hi.split(/\n{2,}/).map((paragraph, index) => (
                                    <p
                                      key={index}
                                      className="whitespace-pre-line text-sm leading-6 text-white/60"
                                    >
                                      {paragraph}
                                    </p>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : row.id)}
                        aria-expanded={expanded}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {expanded ? 'Hide' : 'Read'}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${
                            expanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(row)}
                        disabled={busy}
                        aria-label={`Edit ${row.title}`}
                        title="Edit"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/75 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void renotify(row)}
                        disabled={busy || status === 'ended'}
                        aria-label={`Re-post ${row.title}`}
                        title={
                          status === 'ended'
                            ? 'Ended announcements need a new end time before re-posting'
                            : 'Re-post so people who already dismissed it see it again'
                        }
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/75 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(row)}
                        disabled={busy}
                        aria-label={`Delete ${row.title}`}
                        title="Delete"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-400/30 text-red-200 transition-colors hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </motion.li>
              )
            })}
          </ul>
        )}
      </section>

      <NoticeModal
        open={pendingDelete !== null}
        onDismiss={() => {
          if (!busy) setPendingDelete(null)
        }}
        labelledBy="delete-announcement-title"
        icon={<Trash2 className="h-5 w-5" aria-hidden="true" />}
        title="Delete announcement?"
        eyebrow="Confirm"
        dismissLabel="Close delete dialog"
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              disabled={busy}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-medium text-white transition-colors hover:bg-white/5 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-500 px-4 text-sm font-bold text-white transition-colors hover:bg-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              )}
              Delete
            </button>
          </div>
        }
      >
        <p className="text-sm leading-6 text-white/75">
          “{pendingDelete?.title ?? ''}” will be removed immediately for everyone. This cannot be
          undone.
        </p>
      </NoticeModal>

      <NoticeModal
        open={previewOpen}
        onDismiss={() => setPreviewOpen(false)}
        labelledBy="announcement-preview-title"
        icon={<Megaphone className="h-5 w-5" aria-hidden="true" />}
        title={previewTitle}
        eyebrow={draft.pinned ? 'Preview · Announcement · Pinned' : 'Preview · Announcement'}
        dismissLabel="Close preview"
        footer={
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Close preview
          </button>
        }
      >
        {draft.body.trim() ? (
          draft.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line text-sm leading-6 text-white/75">
              {paragraph}
            </p>
          ))
        ) : (
          <p className="text-sm italic text-white/40">Your message will appear here.</p>
        )}
        {draft.body_hi.trim() ? (
          <div className="space-y-2 border-l-2 border-primary/30 pl-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
              Hindi
            </p>
            {draft.body_hi.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index} className="whitespace-pre-line text-sm leading-6 text-white/60">
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
      </NoticeModal>
    </div>
  )
}
