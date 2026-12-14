'use client'

import { useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Trophy, X } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import { useLeaderboard } from '@/hooks/useLeaderboard'
import { LeaderboardPanel } from '@/components/gamification/LeaderboardPanel'

export const LeaderboardSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { user } = useAuth()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const reduce = useReducedMotion()
  const board = useLeaderboard(open, Boolean(user))

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={l('Leaderboard', 'लीडरबोर्ड')}
            initial={reduce ? undefined : { y: 32, opacity: 0, scale: 0.98 }}
            animate={reduce ? undefined : { y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? undefined : { y: 24, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0b0c12] p-4 shadow-2xl sm:rounded-3xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Trophy aria-hidden="true" className="h-4 w-4" />
                </span>
                <h2 className="font-display text-lg font-semibold">{l('Leaderboard', 'लीडरबोर्ड')}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={l('Close', 'बंद करें')}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <LeaderboardPanel
              scope={board.scope}
              onScopeChange={board.setScope}
              onDivisionChange={board.setDivision}
              payload={board.payload}
              level={board.level}
              loading={board.loading}
              error={board.error}
              signedIn={Boolean(user)}
              onRetry={board.reload}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default LeaderboardSheet
