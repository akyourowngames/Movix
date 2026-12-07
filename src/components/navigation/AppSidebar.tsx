'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bookmark,
  Clapperboard,
  Film,
  Flame,
  House,
  Info,
  LogIn,
  LogOut,
  Map,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Trophy,
  Volleyball,
  X,
  Zap,
} from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import { useGamification } from '@/hooks/useGamification'
import { useSidebar } from '@/components/navigation/SidebarProvider'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import LanguageToggle from '@/components/LanguageToggle'
import FeedbackTrigger from '@/components/feedback/FeedbackTrigger'

const SECTIONS = [
  {
    label: { en: 'Discover', hi: 'खोजें' },
    items: [
      { href: '/', icon: House, en: 'Home', hi: 'होम' },
      { href: '/browse', icon: Clapperboard, en: 'Browse', hi: 'ब्राउज़' },
      { href: '/sports', icon: Volleyball, en: 'Sports', hi: 'खेल' },
      { href: '/search', icon: Search, en: 'Search', hi: 'खोज' },
    ],
  },
  {
    label: { en: 'Library', hi: 'लाइब्रेरी' },
    items: [
      { href: '/profile', icon: Bookmark, en: 'My List', hi: 'मेरी लिस्ट' },
      { href: '/leaderboard', icon: Trophy, en: 'Leaderboard', hi: 'लीडरबोर्ड' },
    ],
  },
  {
    label: { en: 'Community', hi: 'कम्युनिटी' },
    items: [{ href: '/roadmap', icon: Map, en: 'Roadmap', hi: 'रोडमैप' }],
  },
  {
    label: { en: 'Company', hi: 'कंपनी' },
    items: [
      { href: '/about', icon: Info, en: 'About', hi: 'परिचय' },
      { href: '/privacy', icon: ShieldCheck, en: 'Privacy', hi: 'गोपनीयता' },
    ],
  },
]

const navItemClass = (active: boolean) =>
  `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
    active
      ? 'bg-primary/12 text-primary'
      : 'text-white/65 hover:bg-white/5 hover:text-white'
  }`

export default function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { open, closeSidebar } = useSidebar()
  const { user, profile, signOut } = useAuth()
  const { language } = useLanguage()
  const gamification = useGamification(user?.id)
  const asideRef = useRef<HTMLElement>(null)
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  useEffect(() => {
    closeSidebar()
  }, [pathname, closeSidebar])

  useEffect(() => {
    if (!open) return
    asideRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSidebar()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, closeSidebar])

  const displayName =
    profile?.display_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Account'
  const initial = (displayName[0] || 'U').toUpperCase()
  const stats = gamification.data

  const handleSignOut = async () => {
    await signOut()
    closeSidebar()
    router.push('/')
    router.refresh()
  }

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label={l('Close navigation', 'नेविगेशन बंद करें')}
          onClick={closeSidebar}
          className="fixed inset-0 z-[64] bg-black/60 backdrop-blur-sm md:hidden"
        />
      ) : null}

      <aside
        ref={asideRef}
        tabIndex={-1}
        aria-label={l('Main navigation', 'मुख्य नेविगेशन')}
        className={`fixed inset-y-0 left-0 z-[65] flex w-[280px] flex-col border-r border-white/10 bg-[#08090c] outline-none transition-transform duration-200 md:z-30 md:w-[264px] md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div aria-hidden="true" className="h-[env(safe-area-inset-top)] shrink-0" />
        <div className="flex items-center justify-between border-b border-white/5 px-4 py-4">
          <Link href="/" className="flex min-w-0 items-center gap-2.5" onClick={closeSidebar}>
            <Film className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-primary">CineHindi</span>
            <span className="hidden pb-0.5 text-[9px] uppercase tracking-[0.24em] text-white/30 sm:block">
              सिनेमाघर
            </span>
          </Link>
          <button
            type="button"
            onClick={closeSidebar}
            aria-label={l('Close navigation', 'नेविगेशन बंद करें')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {SECTIONS.map((section) => (
            <div key={section.label.en}>
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/30">
                {l(section.label.en, section.label.hi)}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const active =
                    item.href === '/'
                      ? pathname === '/'
                      : pathname === item.href || pathname.startsWith(`${item.href}/`)
                  const Icon = item.icon
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={closeSidebar}
                        aria-current={active ? 'page' : undefined}
                        className={navItemClass(active)}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {l(item.en, item.hi)}
                      </Link>
                    </li>
                  )
                })}
                {section.label.en === 'Community' ? (
                  <li>
                    <FeedbackTrigger className={`${navItemClass(false)} w-full text-left`}>
                      <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {l('Send feedback', 'फीडबैक भेजें')}
                    </FeedbackTrigger>
                  </li>
                ) : null}
              </ul>
            </div>
          ))}
        </nav>

        <div className="space-y-3 border-t border-white/5 p-3">
          {user ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <Link href="/profile" onClick={closeSidebar} className="flex items-center gap-2.5">
                <Avatar className="h-9 w-9 border border-white/10">
                  {profile?.avatar_url ? <AvatarImage src={profile.avatar_url} alt={displayName} /> : null}
                  <AvatarFallback>{initial}</AvatarFallback>
                </Avatar>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white">{displayName}</span>
                  <span className="block truncate text-[11px] text-white/40">{user.email}</span>
                </span>
              </Link>
              {stats ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-white/70">
                    <Flame
                      className={`h-3 w-3 ${stats.watched_today ? 'text-primary' : 'text-white/35'}`}
                      aria-hidden="true"
                    />
                    {stats.current_streak}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-white/70">
                    <Zap className="h-3 w-3 text-primary" aria-hidden="true" />
                    {stats.xp.toLocaleString('en-IN')} XP
                  </span>
                  <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
                    {l(`Level ${stats.level}`, `लेवल ${stats.level}`)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <Link
              href="/login"
              onClick={closeSidebar}
              className="flex min-h-11 items-center gap-2.5 rounded-xl border border-primary/35 bg-primary/10 px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/15"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {l('Sign in to save progress', 'प्रगति सेव करने के लिए साइन इन करें')}
            </Link>
          )}

          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] text-white/40">{l('Language', 'भाषा')}</span>
            <LanguageToggle />
          </div>

          {user ? (
            <div className="flex items-center gap-1">
              <Link
                href="/account"
                onClick={closeSidebar}
                className="flex min-h-10 flex-1 items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-white/60 transition-colors hover:bg-white/5 hover:text-white"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                {l('Account settings', 'अकाउंट सेटिंग्स')}
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label={l('Sign out', 'साइन आउट')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white/45 transition-colors hover:bg-white/5 hover:text-white"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  )
}
