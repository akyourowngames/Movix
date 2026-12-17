'use client'

import { useCallback, useEffect, useState } from 'react'
import { Megaphone } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import NoticeModal from '@/components/NoticeModal'
import { isReleaseUnseen, WHATS_NEW_DISMISSED_EVENT } from '@/lib/releases'
import type { Announcement, AnnouncementList } from '@/lib/announcements'

interface Props {
  /** Namespace used for the per-user "seen" keys in localStorage. */
  storagePrefix?: string
}

const POLL_INTERVAL_MS = 60_000

const seenKey = (storagePrefix: string, item: Announcement) =>
  `${storagePrefix}:seen-announcement:${item.id}:v${item.version}`

const readSeen = (storagePrefix: string, item: Announcement): boolean => {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(seenKey(storagePrefix, item)) === '1'
  } catch {
    return true
  }
}

const markSeen = (storagePrefix: string, item: Announcement) => {
  try {
    window.localStorage.setItem(seenKey(storagePrefix, item), '1')
  } catch {
    // Best-effort; the announcement may simply reappear next visit.
  }
}

const renderBody = (body: string) =>
  body.split(/\n{2,}/).map((paragraph, index) => (
    <p key={index} className="whitespace-pre-line text-sm leading-6 text-white/75">
      {paragraph}
    </p>
  ))

export default function AnnouncementDialog({ storagePrefix = 'cinehindi' }: Props) {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const { loading: authLoading, user } = useAuth()
  const userId = user?.id ?? null

  const [items, setItems] = useState<Announcement[]>([])
  const [active, setActive] = useState<Announcement | null>(null)
  const [releasePending, setReleasePending] = useState(false)

  // Let the "What's new" release notes finish first when both are queued.
  useEffect(() => {
    if (!isReleaseUnseen()) return
    setReleasePending(true)
    const handle = () => setReleasePending(false)
    window.addEventListener(WHATS_NEW_DISMISSED_EVENT, handle)
    return () => window.removeEventListener(WHATS_NEW_DISMISSED_EVENT, handle)
  }, [])

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/announcements', { cache: 'no-store' })
      if (!response.ok) return
      const payload = (await response.json()) as AnnouncementList
      if (Array.isArray(payload?.items)) setItems(payload.items)
    } catch {
      // Announcements are best-effort; never block the UI.
    }
  }, [])

  // Fetch when the signed-in account is known, and clear when it signs out.
  useEffect(() => {
    if (authLoading) return
    if (!userId) {
      setItems([])
      setActive(null)
      return
    }
    void load()
  }, [authLoading, userId, load])

  // Pick up announcements posted while this tab is already open.
  useEffect(() => {
    if (authLoading || !userId) return
    const refresh = () => {
      if (document.visibilityState === 'visible') void load()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, POLL_INTERVAL_MS)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [authLoading, userId, load])

  // Auto-open the next unseen announcement, in server order (pinned first).
  useEffect(() => {
    if (authLoading || releasePending || active) return
    const next = items.find((item) => !readSeen(storagePrefix, item))
    if (next) setActive(next)
  }, [items, active, authLoading, releasePending, storagePrefix])

  const dismiss = useCallback(() => {
    setActive((current) => {
      if (current) markSeen(storagePrefix, current)
      return null
    })
  }, [storagePrefix])

  const title = active
    ? active.title_hi && language === 'hi'
      ? active.title_hi
      : active.title
    : ''
  const body = active
    ? active.body_hi && language === 'hi'
      ? active.body_hi
      : active.body
    : ''

  return (
    <NoticeModal
      open={active !== null}
      onDismiss={dismiss}
      labelledBy="announcement-title"
      icon={<Megaphone className="h-5 w-5" aria-hidden="true" />}
      title={title}
      eyebrow={
        active?.pinned
          ? l('Announcement · Pinned', 'अधिसूचना · पिन किया')
          : l('Announcement', 'अधिसूचना')
      }
      dismissLabel={l('Dismiss announcement', 'अधिसूचना बंद करें')}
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
            {l('This notice is shown once.', 'यह सूचना एक बार दिखेगी।')}
          </p>
        </>
      }
    >
      {active ? renderBody(body) : null}
    </NoticeModal>
  )
}
