'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Send, X } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { TELEGRAM_CHANNEL_URL } from '@/lib/telegram/links'

const CHANNEL_URL = TELEGRAM_CHANNEL_URL
const STORAGE_KEY = 'movix:telegram-float-dismissed'
const REASK_AFTER_MS = 30 * 24 * 60 * 60 * 1000
const HIDDEN_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/admin',
  '/watch',
  '/watch-party',
  '/account',
  '/profile',
  '/downloads',
]

export default function TelegramFloat() {
  const pathname = usePathname()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const [show, setShow] = useState(false)

  const hidden = HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  useEffect(() => {
    if (hidden) {
      setShow(false)
      return
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const at = Number(raw)
        if (Number.isFinite(at) && Date.now() - at < REASK_AFTER_MS) {
          setShow(false)
          return
        }
      }
    } catch {
      // Storage can be blocked; showing the button is still fine.
    }
    setShow(true)
  }, [hidden, pathname])

  if (!show || hidden) return null

  const dismiss = () => {
    setShow(false)
    try {
      localStorage.setItem(STORAGE_KEY, String(Date.now()))
    } catch {
      // Dismissal is best-effort.
    }
  }

  return (
    <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+16px)] left-3 z-40 sm:left-5">
      <a
        href={CHANNEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={l(
          'Join our Telegram channel for new releases',
          'नई रिलीज़ के लिए हमारा टेलीग्राम चैनल जॉइन करें'
        )}
        className="group flex items-center gap-2.5 rounded-full border border-white/15 bg-[#0c0d11]/95 py-1.5 pl-1.5 pr-4 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.85)] backdrop-blur transition-colors hover:border-[#229ED9]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#229ED9] text-white">
          <Send className="h-4 w-4 -translate-x-px" aria-hidden="true" />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold text-white">
            {l('Join Telegram', 'टेलीग्राम जॉइन करें')}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#7CC7EA]">
            {l('New release alerts', 'नई रिलीज़ अलर्ट')}
          </span>
        </span>
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label={l('Hide Telegram button', 'टेलीग्राम बटन छिपाएं')}
        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/15 bg-[#0c0d11] text-white/55 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  )
}
