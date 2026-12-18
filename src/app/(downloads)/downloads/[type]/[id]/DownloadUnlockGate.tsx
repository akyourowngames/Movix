'use client'

import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, LockKeyhole } from 'lucide-react'
import type { ProviderPanel } from '@/lib/directSources'
import DownloadProviders from './DownloadProviders'
import TelegramJoinCard from './TelegramJoinCard'

const DIRECT_LINK_URL = 'https://uplcm.com/4/12514152'
const UNLOCK_KEY = 'movix:downloads:unlocked'

export default function DownloadUnlockGate({ panels }: { panels: ProviderPanel[] }) {
  const [unlocked, setUnlocked] = useState(false)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    try {
      setUnlocked(sessionStorage.getItem(UNLOCK_KEY) === '1')
    } catch {
      // Storage can be blocked; the gate still works without persistence.
    }
    setChecked(true)
  }, [])

  const unlock = useCallback(() => {
    try {
      sessionStorage.setItem(UNLOCK_KEY, '1')
    } catch {
      // Persisting is best-effort.
    }
    void fetch('/api/pulse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'download_unlock', path: window.location.pathname }),
      keepalive: true,
    }).catch(() => {
      // Analytics is best-effort and must never block the unlock.
    })
    setUnlocked(true)
  }, [])

  if (unlocked) {
    return (
      <>
        <DownloadProviders panels={panels} />
        <TelegramJoinCard />
      </>
    )
  }

  if (!checked) {
    return (
      <div
        aria-hidden="true"
        className="mt-5 h-44 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
      />
    )
  }

  const mirrorTotal = panels.reduce((total, panel) => total + panel.total, 0)

  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-b from-primary/[0.08] to-transparent">
      <div className="flex flex-col items-start gap-5 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
            <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Unlock all {mirrorTotal} download {mirrorTotal === 1 ? 'mirror' : 'mirrors'}
            </h3>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-muted-foreground">
              One click opens a sponsored page in a new tab and reveals every provider, quality
              and size below. That&apos;s what keeps CineHindi free.
            </p>
          </div>
        </div>

        <a
          href={DIRECT_LINK_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={unlock}
          className="group inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto"
        >
          Unlock download links
          <ExternalLink
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </a>
      </div>
      <p className="border-t border-white/[0.06] px-5 py-2.5 text-[11px] text-muted-foreground/80 sm:px-6">
        Opens a sponsored page in a new tab · unlocked for the rest of this visit
      </p>
    </div>
  )
}
