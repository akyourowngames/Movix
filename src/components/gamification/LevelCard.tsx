'use client'

import { Sparkles } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { LevelBadge } from '@/components/gamification/LevelBadge'
import { XpProgressBar } from '@/components/gamification/XpProgressBar'
import {
  levelProgress,
  levelTitle,
  nextLevelXp,
  xpForLevel,
  type GamificationProfile,
} from '@/lib/gamification'

export const LevelCard = ({ profile }: { profile: GamificationProfile }) => {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  const progress = levelProgress(profile.xp)
  const nextXp = nextLevelXp(profile.xp)
  const toNext = Math.max(0, nextXp - profile.xp)
  const nextTitle = levelTitle(profile.level + 1)
  const currentTitle = levelTitle(profile.level)
  const earnedInLevel = profile.xp - xpForLevel(profile.level)

  return (
    <div className="rounded-2xl border border-white/10 bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow text-muted-foreground">{l('Your level', 'आपका लेवल')}</p>
        <LevelBadge level={profile.level} />
      </div>

      <div className="mt-4 flex items-end gap-3">
        <span className="font-display text-5xl font-bold leading-none tabular-nums text-primary">
          {profile.level}
        </span>
        <div className="pb-1">
          <p className="font-display text-lg font-semibold">
            {language === 'hi' ? currentTitle.hi : currentTitle.en}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {profile.xp.toLocaleString('en-IN')} XP
          </p>
        </div>
      </div>

      <XpProgressBar value={progress} label={l('Progress to next level', 'अगले लेवल तक')} className="mt-5" />

      <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Sparkles aria-hidden="true" className="h-3 w-3 text-primary" />
          {earnedInLevel} / {nextXp - xpForLevel(profile.level)} XP
        </span>
        <span className="tabular-nums">
          {toNext} XP {l('to next level', 'अगले लेवल तक')}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {l('Next:', 'अगला:')} {language === 'hi' ? nextTitle.hi : nextTitle.en}
      </p>
    </div>
  )
}
