'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, Bookmark, Film, ListChecks, LogOut, Menu, MessageSquare, Search, Settings2, Trophy, UserRound } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import FeedbackTrigger from '@/components/feedback/FeedbackTrigger'
import NavbarSearch from '@/components/NavbarSearch'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import LanguageToggle from '@/components/LanguageToggle'
import LeaderboardSheet from '@/components/gamification/LeaderboardSheet'
import { useSidebar } from '@/components/navigation/SidebarProvider'

export default function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false)
    const [menuOpen, setMenuOpen] = useState(false)
    const [boardOpen, setBoardOpen] = useState(false)
    const [signOutError, setSignOutError] = useState(false)
    const [signingOut, setSigningOut] = useState(false)
    const menuRef = useRef<HTMLDivElement>(null)
    const router = useRouter()
    const { user, profile, loading, signOut } = useAuth()
    const { openSidebar } = useSidebar()
    const { language } = useLanguage()
    const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 20)
        }
        window.addEventListener('scroll', handleScroll)
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    useEffect(() => {
        if (!menuOpen) return

        const handleClick = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setMenuOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClick)
        return () => document.removeEventListener('mousedown', handleClick)
    }, [menuOpen])

    const handleSignOut = async () => {
        if (signingOut) return
        setSigningOut(true)
        setSignOutError(false)
        try {
            await signOut()
            setMenuOpen(false)
            router.push('/')
            router.refresh()
        } catch {
            setSignOutError(true)
        } finally {
            setSigningOut(false)
        }
    }

    const displayName =
        profile?.display_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Account'
    const initial = (displayName[0] || 'U').toUpperCase()

    return (
        <nav aria-label={l('Primary navigation', 'मुख्य नेविगेशन')} className={`fixed top-0 z-50 border-b transition-colors duration-200 pointer-events-auto md:left-[264px] md:w-[calc(100%-264px)] ${isScrolled ? 'glassmorphism border-b-white/10 py-3' : 'border-transparent bg-gradient-to-b from-black/70 to-transparent py-4'
            }`}>
            <div aria-hidden="true" className="h-[env(safe-area-inset-top)] md:hidden" />
            <div className="page-shell flex min-h-12 items-center justify-between gap-4">
                {/* Mobile menu + desktop search */}
                <div className="flex min-w-0 flex-1 items-center gap-3">
                    <button
                        type="button"
                        onClick={openSidebar}
                        aria-label={l('Open navigation', 'नेविगेशन खोलें')}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
                    >
                        <Menu className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <Link href="/" className="group flex shrink-0 items-center gap-2 md:hidden">
                        <Film className="h-6 w-6 text-primary" />
                        <span className="font-display text-lg font-bold tracking-tight text-primary">CineHindi</span>
                    </Link>
                    <div className="hidden min-w-0 md:flex">
                        <NavbarSearch />
                    </div>
                </div>

                {/* Right Section */}
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-3 lg:gap-5">
                    <Link
                        href="/search"
                        aria-label={l('Search', 'खोज')}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:hidden"
                    >
                        <Search className="h-5 w-5" aria-hidden="true" />
                    </Link>

                    <div className="hidden sm:block">
                        <LanguageToggle />
                    </div>

                    <button
                        type="button"
                        onClick={() => setBoardOpen(true)}
                        aria-label={l('Leaderboard', 'लीडरबोर्ड')}
                        className="hidden min-h-11 min-w-11 items-center justify-center rounded-full text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:inline-flex"
                    >
                        <Trophy aria-hidden="true" className="h-5 w-5" />
                    </button>

                    <Link href="/profile" className="relative hidden min-h-11 min-w-11 items-center justify-center rounded-full text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex" aria-label={l('My list', 'मेरी लिस्ट')}>
                        <Bookmark className="h-5 w-5" />
                    </Link>

                    {loading ? (
                        <div className="h-9 w-9 rounded-full skeleton-surface" aria-label="Loading account" />
                    ) : user ? (
                        <div className="relative" ref={menuRef}>
                            <button
                                onClick={() => setMenuOpen((open) => !open)}
                                className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                                aria-label="Account menu"
                                aria-expanded={menuOpen}
                            >
                                <Avatar className="w-9 h-9 border-2 border-white/10 hover:border-primary/50 transition-colors">
                                    {profile?.avatar_url ? <AvatarImage src={profile.avatar_url} alt={displayName} /> : null}
                                    <AvatarFallback>{initial}</AvatarFallback>
                                </Avatar>
                            </button>

                            {menuOpen && (
                                    <div
                                        className="absolute right-0 top-12 w-60 animate-[soft-rise-in_150ms_ease-out] overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/95 p-2 shadow-2xl backdrop-blur-xl"
                                    >
                                        <div className="border-b border-white/5 px-3 py-2.5">
                                            <p className="truncate text-sm font-semibold">{displayName}</p>
                                            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                                        </div>
                                        <Link
                                            href="/profile"
                                            onClick={() => setMenuOpen(false)}
                                            className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white"
                                        >
                                            <UserRound className="h-4 w-4" />
                                            {l('My profile', 'मेरा प्रोफ़ाइल')}
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setMenuOpen(false)
                                                setBoardOpen(true)
                                            }}
                                            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white"
                                        >
                                            <Trophy className="h-4 w-4" />
                                            {l('Leaderboard', 'लीडरबोर्ड')}
                                        </button>
                                        <Link
                                            href="/account"
                                            onClick={() => setMenuOpen(false)}
                                            className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white"
                                        >
                                            <Settings2 className="h-4 w-4" />
                                            {l('Account settings', 'अकाउंट सेटिंग्स')}
                                        </Link>
                                        <Link
                                            href="/roadmap#your-requests"
                                            onClick={() => setMenuOpen(false)}
                                            className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white"
                                        >
                                            <ListChecks className="h-4 w-4" />
                                            {l('My feedback', 'मेरा फीडबैक')}
                                        </Link>
                                        <FeedbackTrigger
                                            onClick={() => setMenuOpen(false)}
                                            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                        >
                                            <MessageSquare className="h-4 w-4" />
                                            {l('Give feedback', 'फीडबैक दें')}
                                        </FeedbackTrigger>
                                        <button
                                            type="button"
                                            onClick={handleSignOut}
                                            disabled={signingOut}
                                            className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
                                        >
                                            <LogOut className="h-4 w-4" />
                                            {signingOut
                                                ? l('Signing out…', 'साइन आउट हो रहा है…')
                                                : l('Sign out', 'साइन आउट')}
                                        </button>
                                        {signOutError && (
                                            <p role="alert" className="flex items-start gap-2 px-3 py-2 text-xs text-amber-200">
                                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                {l('Could not sign out. Please try again.', 'साइन आउट नहीं हो सका। फिर कोशिश करें।')}
                                            </p>
                                        )}
                                    </div>
                            )}
                        </div>
                    ) : (
                        <Link
                            href="/login"
                            aria-label={l('Sign in', 'साइन इन')}
                            className="flex min-h-11 items-center gap-2 rounded-full border border-white/20 px-3 py-2 text-sm font-semibold text-white transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4"
                        >
                            <UserRound className="h-4 w-4" />
                            <span className="hidden sm:inline">{l('Sign in', 'साइन इन')}</span>
                        </Link>
                    )}
                </div>
            </div>
            <LeaderboardSheet open={boardOpen} onClose={() => setBoardOpen(false)} />
        </nav>
    )
}
