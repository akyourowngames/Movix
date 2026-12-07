'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Bookmark,
  Clapperboard,
  Flame,
  House,
  UserRound,
  Volleyball,
  Zap,
} from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useGamification } from '@/hooks/useGamification'
import { useLanguage } from '@/components/LanguageProvider'

const TABS = [
  { href: '/', icon: House, en: 'Home', hi: 'होम' },
  { href: '/browse', icon: Clapperboard, en: 'Browse', hi: 'ब्राउज़' },
  { href: '/sports', icon: Volleyball, en: 'Sports', hi: 'खेल' },
  { href: '/profile', icon: Bookmark, en: 'My List', hi: 'मेरी लिस्ट' },
  { href: '/account', icon: UserRound, en: 'Account', hi: 'अकाउंट' },
]

export default function MobileTabBar() {
  const pathname = usePathname()
  const { user } = useAuth()
  const { language } = useLanguage()
  const gamification = useGamification(user?.id)
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  useEffect(() => {
    const root = document.documentElement
    if (pathname.startsWith('/watch-party')) {
      root.classList.remove('has-tabbar')
    } else {
      root.classList.add('has-tabbar')
    }
    return () => root.classList.remove('has-tabbar')
  }, [pathname])

  if (pathname.startsWith('/watch-party')) return null

  const stats = gamification.data

  return (
    <nav
      aria-label={l('Mobile navigation', 'मोबाइल नेविगेशन')}
      className="fixed inset-x-0 bottom-0 z-40 md:hidden"
    >
      {stats ? (
        <div className="flex items-center justify-between border-t border-white/5 bg-zinc-950/95 px-4 py-1 text-[10px] font-semibold tabular-nums text-white/55 backdrop-blur-xl">
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Flame
                aria-hidden="true"
                className={`h-3 w-3 ${stats.watched_today ? 'text-primary' : 'text-white/35'}`}
              />
              {stats.current_streak}
              <span className="font-normal text-white/35">{l('day', 'दिन')}</span>
            </span>
            <span className="flex items-center gap-1">
              <Zap aria-hidden="true" className="h-3 w-3 text-primary" />
              {stats.xp.toLocaleString('en-IN')} XP
            </span>
          </span>
          <span className="text-white/40">
            {l(`Level ${stats.level}`, `लेवल ${stats.level}`)}
          </span>
        </div>
      ) : null}

      <div className="flex items-stretch justify-around border-t border-white/10 bg-zinc-950/95 backdrop-blur-xl [padding-bottom:env(safe-area-inset-bottom)]">
        {TABS.map((tab) => {
          const active =
            tab.href === '/' ? pathname === '/' : pathname === tab.href || pathname.startsWith(`${tab.href}/`)
          const Icon = tab.icon
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'text-primary' : 'text-white/55 hover:text-white'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" strokeWidth={active ? 2.4 : 2} />
              {l(tab.en, tab.hi)}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
