'use client'

import {
  Award,
  Clapperboard,
  Crown,
  Film,
  Flame,
  Medal,
  Popcorn,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import type { AchievementView } from '@/lib/gamification'

const ICONS: Record<string, LucideIcon> = {
  award: Award,
  clapperboard: Clapperboard,
  popcorn: Popcorn,
  film: Film,
  trophy: Trophy,
  medal: Medal,
  crown: Crown,
  flame: Flame,
}

const ACCENT_TILE: Record<AchievementView['accent'], string> = {
  gold: 'border-primary/40 bg-primary/5',
  crimson: 'border-accent/40 bg-accent/5',
  teal: 'border-teal-400/40 bg-teal-400/5',
  violet: 'border-violet-400/40 bg-violet-400/5',
}

const ACCENT_ICON: Record<AchievementView['accent'], string> = {
  gold: 'bg-primary/15 text-primary',
  crimson: 'bg-accent/15 text-accent',
  teal: 'bg-teal-400/15 text-teal-300',
  violet: 'bg-violet-400/15 text-violet-300',
}

const formatUnlockDate = (value: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(date)
}

export const AchievementGrid = ({ achievements }: { achievements: AchievementView[] }) => {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  if (!achievements.length) return null

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-display text-lg font-semibold">{l('Achievements', 'उपलब्धियाँ')}</h3>
        <p className="text-xs tabular-nums text-muted-foreground">
          {achievements.filter((item) => item.unlocked).length}/{achievements.length}
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {achievements.map((achievement) => {
          const Icon = ICONS[achievement.badge_icon] ?? Award
          const percent = Math.min(100, Math.max(0, Math.round(achievement.progress * 100)))

          return (
            <li
              key={achievement.slug}
              className={`rounded-2xl border p-4 transition-colors ${
                achievement.unlocked
                  ? ACCENT_TILE[achievement.accent]
                  : 'border-white/10 bg-white/[0.02]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    achievement.unlocked
                      ? ACCENT_ICON[achievement.accent]
                      : 'bg-white/5 text-muted-foreground'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </div>
                {achievement.unlocked ? (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                    +{achievement.xp_reward} XP
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                    {Math.round(achievement.progress * achievement.threshold)}/{achievement.threshold}
                  </span>
                )}
              </div>

              <p className={`mt-3 text-sm font-semibold ${achievement.unlocked ? '' : 'text-muted-foreground'}`}>
                {language === 'hi' ? achievement.title_hi : achievement.title}
              </p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                {language === 'hi' ? achievement.description_hi : achievement.description}
              </p>

              {achievement.unlocked ? (
                <p className="mt-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                  {formatUnlockDate(achievement.unlocked_at)}
                </p>
              ) : (
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  aria-label={language === 'hi' ? achievement.title_hi : achievement.title}
                  className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
                >
                  <div
                    className="h-full rounded-full bg-primary/60"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
