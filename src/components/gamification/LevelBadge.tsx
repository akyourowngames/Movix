'use client'

import { Crown, Sparkles } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { levelTier, levelTitle, type LevelTier } from '@/lib/gamification'

const TIER_CLASS: Record<LevelTier, string> = {
  bronze: 'border-amber-700/50 bg-amber-700/10 text-amber-500',
  silver: 'border-zinc-300/40 bg-zinc-300/10 text-zinc-300',
  gold: 'border-primary/40 bg-primary/10 text-primary',
  crimson: 'border-accent/50 bg-accent/10 text-accent',
  prism: 'border-fuchsia-400/50 bg-fuchsia-400/10 text-fuchsia-300',
}

export const LevelBadge = ({ level, className }: { level: number; className?: string }) => {
  const { language } = useLanguage()
  const title = levelTitle(level)
  const tier = levelTier(level)
  const premium = tier !== 'bronze' && tier !== 'silver'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TIER_CLASS[tier]} ${className ?? ''}`}
    >
      {premium ? (
        <Crown aria-hidden="true" className="h-3 w-3" />
      ) : (
        <Sparkles aria-hidden="true" className="h-3 w-3" />
      )}
      {language === 'hi' ? title.hi : title.en} · L{level}
    </span>
  )
}
