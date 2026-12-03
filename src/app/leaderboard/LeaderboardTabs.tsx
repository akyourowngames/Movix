'use client'

import Link from 'next/link'
import { useLanguage } from '@/components/LanguageProvider'
import type { LeaderboardScope } from '@/lib/gamification'

const TABS: Array<{ id: LeaderboardScope; en: string; hi: string; href: string }> = [
  { id: 'weekly', en: 'This week', hi: 'इस हफ्ते', href: '/leaderboard' },
  { id: 'all', en: 'All time', hi: 'अब तक', href: '/leaderboard?scope=all' },
]

export const LeaderboardTabs = ({ scope }: { scope: LeaderboardScope }) => {
  const { language } = useLanguage()

  return (
    <div className="mb-6 inline-flex rounded-full border border-white/10 bg-white/5 p-1 text-sm">
      {TABS.map((tab) => {
        const active = scope === tab.id
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-full px-4 py-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active ? 'bg-primary text-black' : 'text-white/70 hover:text-white'
            }`}
          >
            {language === 'hi' ? tab.hi : tab.en}
          </Link>
        )
      })}
    </div>
  )
}
