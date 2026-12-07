'use client'

import { useEffect } from 'react'
import { MessageSquare } from 'lucide-react'
import { useFeedback } from '@/components/feedback/FeedbackProvider'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import { FEEDBACK_PROMPTED_KEY } from '@/lib/feedback'
import {
  isReleaseUnseen,
  WHATS_NEW_DISMISSED_EVENT,
} from '@/lib/releases'

const AUTO_OPEN_DELAY_MS = 8000

export default function FeedbackLauncher() {
  const { openFeedback } = useFeedback()
  const { user } = useAuth()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  useEffect(() => {
    if (!user) return
    let timer: ReturnType<typeof setTimeout> | undefined

    const alreadyPrompted = () => {
      try {
        return Boolean(window.localStorage.getItem(FEEDBACK_PROMPTED_KEY))
      } catch {
        return true
      }
    }

    const scheduleAutoOpen = () => {
      if (alreadyPrompted()) return
      timer = setTimeout(() => {
        try {
          window.localStorage.setItem(FEEDBACK_PROMPTED_KEY, '1')
        } catch {
          // Auto-open is best-effort.
        }
        openFeedback()
      }, AUTO_OPEN_DELAY_MS)
    }

    if (isReleaseUnseen()) {
      // Let the release notes land first, then invite feedback.
      window.addEventListener(WHATS_NEW_DISMISSED_EVENT, scheduleAutoOpen, { once: true })
      return () => {
        window.removeEventListener(WHATS_NEW_DISMISSED_EVENT, scheduleAutoOpen)
        if (timer) clearTimeout(timer)
      }
    }

    scheduleAutoOpen()
    return () => {
      if (timer) clearTimeout(timer)
    }
  }, [openFeedback, user])

  return (
    <button
      type="button"
      onClick={openFeedback}
      aria-label={l('Give feedback', 'फीडबैक दें')}
      title={l('Give feedback', 'फीडबैक दें')}
      className="fixed bottom-5 right-4 z-40 hidden h-12 w-12 items-center justify-center rounded-full bg-primary text-black shadow-[0_16px_40px_-12px_rgba(251,191,36,0.55)] transition-transform hover:scale-105 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none sm:right-5 sm:inline-flex"
    >
      <MessageSquare className="h-5 w-5" aria-hidden="true" />
    </button>
  )
}
