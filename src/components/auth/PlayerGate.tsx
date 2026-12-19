'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LockKeyhole, Sparkles } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'

/** Renders the player for signed-in users and an account prompt otherwise. */
export const PlayerGate = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth()
  const { language } = useLanguage()
  const pathname = usePathname()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  if (loading) {
    return (
      <div
        role="status"
        aria-label={l('Loading player', 'प्लेयर लोड हो रहा है')}
        className="aspect-video w-full rounded-2xl border border-white/10 skeleton-surface"
      />
    )
  }

  if (user) return <>{children}</>

  const next = encodeURIComponent(pathname || '/')

  return (
    <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black p-6 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, hsla(var(--primary) / 0.12), transparent 60%)',
        }}
      />
      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
        <LockKeyhole aria-hidden="true" className="h-6 w-6" />
      </div>
      <h2 className="relative mt-4 font-display text-xl font-bold sm:text-2xl">
        {l('Watch this free with an account', 'यह फ्री अकाउंट से देखें')}
      </h2>
      <p className="relative mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        {l(
          'Everything is free to browse. Create a free account to play titles and keep your watchlist, resume points and XP synced.',
          'सब कुछ फ्री में ब्राउज़ करें। टाइटल चलाने और वॉचलिस्ट, रेज़्यूम पॉइंट्स व XP सिंक रखने के लिए फ्री अकाउंट बनाएं।'
        )}
      </p>
      <div className="relative mt-5 flex flex-wrap justify-center gap-3">
        <Link
          href={`/signup?next=${next}`}
          className="flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-black transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
        >
          {l('Create free account', 'फ्री अकाउंट बनाएं')}
        </Link>
        <Link
          href={`/login?next=${next}`}
          className="flex min-h-11 items-center rounded-full border border-white/15 px-5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
        >
          {l('Sign in', 'साइन इन')}
        </Link>
      </div>
      <p className="relative mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Sparkles aria-hidden="true" className="h-3 w-3 text-primary" />
        {l('No card needed · watchlist syncs across devices', 'कार्ड नहीं चाहिए · वॉचलिस्ट सिंक')}
      </p>
    </div>
  )
}

export default PlayerGate
