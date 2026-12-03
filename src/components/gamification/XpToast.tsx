'use client'

import { useEffect, useState } from 'react'
import { Sparkles, Trophy } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import type { HeartbeatResponse } from '@/lib/gamification'

type Tone = 'xp' | 'level' | 'achievement'

const TONE_CLASS: Record<Tone, string> = {
  xp: 'border-primary/40 bg-primary/15 text-primary',
  level: 'border-primary/60 bg-primary/20 text-primary',
  achievement: 'border-accent/50 bg-accent/15 text-accent',
}

export const XpToast = ({ beat }: { beat: HeartbeatResponse | null }) => {
  const { language } = useLanguage()
  const [message, setMessage] = useState<string | null>(null)
  const [tone, setTone] = useState<Tone>('xp')

  useEffect(() => {
    if (!beat) return
    const isHindi = language === 'hi'

    if (beat.achievements_unlocked?.length) {
      const achievement = beat.achievements_unlocked[0]
      setTone('achievement')
      setMessage(
        isHindi
          ? `उपलब्धि: ${achievement.title_hi}`
          : `Achievement: ${achievement.title}`
      )
    } else if (beat.level_up) {
      setTone('level')
      setMessage(
        isHindi
          ? `लेवल ${beat.level_up.to} अनलॉक!`
          : `Level ${beat.level_up.to} unlocked!`
      )
    } else if (beat.xp_gained && beat.xp_gained > 0) {
      setTone('xp')
      setMessage(`+${beat.xp_gained} XP`)
    } else {
      return
    }

    const timer = window.setTimeout(() => setMessage(null), 4000)
    return () => window.clearTimeout(timer)
  }, [beat, language])

  if (!message) return null

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none absolute right-3 top-3 z-30 flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur ${TONE_CLASS[tone]}`}
    >
      {tone === 'achievement' ? (
        <Trophy aria-hidden="true" className="h-3.5 w-3.5" />
      ) : (
        <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
      )}
      {message}
    </div>
  )
}
