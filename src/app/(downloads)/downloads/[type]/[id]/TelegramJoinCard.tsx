'use client'

import { Send } from 'lucide-react'
import { TELEGRAM_CHANNEL_HANDLE, TELEGRAM_CHANNEL_URL } from '@/lib/telegram/links'

export default function TelegramJoinCard() {
  const trackClick = () => {
    void fetch('/api/pulse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'telegram_join_click',
        path: window.location.pathname,
      }),
      keepalive: true,
    }).catch(() => {
      // Analytics is best-effort and must never block the channel link.
    })
  }

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#229ED9]/[0.08] to-transparent">
      <div className="flex flex-col items-start gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-white">
            <Send className="h-5 w-5 -translate-x-px" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Files are posted in the channel first
            </h3>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-muted-foreground">
              Join {TELEGRAM_CHANNEL_HANDLE} for release-day drops, mirror updates and new titles.
            </p>
          </div>
        </div>

        <a
          href={TELEGRAM_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={trackClick}
          className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto"
        >
          Join {TELEGRAM_CHANNEL_HANDLE}
          <Send className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
      <p className="border-t border-white/[0.06] px-5 py-2.5 text-[11px] text-muted-foreground/80 sm:px-6">
        Opens Telegram in a new tab · provider mirrors below stay available
      </p>
    </div>
  )
}
