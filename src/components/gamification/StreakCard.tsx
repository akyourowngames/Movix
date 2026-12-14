'use client'

import { Flame } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import type { GamificationProfile } from '@/lib/gamification'

export const StreakCard = ({ profile }: { profile: GamificationProfile }) => {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const active = profile.watched_today
  const broken = !active && profile.current_streak === 0 && Boolean(profile.last_watch_date)

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-card p-5 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow text-muted-foreground">{l('Streak', 'स्ट्रीक')}</p>
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            active ? 'bg-primary/20 text-primary' : 'bg-white/5 text-muted-foreground'
          }`}
        >
          <Flame aria-hidden="true" className={`h-5 w-5 ${active ? 'fill-primary/30' : ''}`} />
        </div>
      </div>

      <div className="mt-4">
        <p className="font-display text-4xl font-bold tabular-nums">
          {profile.current_streak}
          <span className="ml-1 text-base font-semibold text-muted-foreground">
            {l('days', 'दिन')}
          </span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {active
            ? l('Watched today — streak is alive.', 'आज देख लिया — स्ट्रीक ज़िंदा है।')
            : broken
              ? l(
                  'Streak broken — watch today to start a new one.',
                  'स्ट्रीक टूट गई — आज देखकर नई शुरू करें।'
                )
              : l('Watch 1 minute today to keep it alive.', 'स्ट्रीक बचाने के लिए आज 1 मिनट देखें।')}
        </p>
        <p className="mt-3 text-[11px] uppercase tracking-wider text-muted-foreground">
          {l('Longest', 'सबसे लंबी')}:{' '}
          <span className="text-white tabular-nums">{profile.longest_streak}</span>
        </p>
      </div>
    </div>
  )
}
