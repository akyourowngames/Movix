import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import LeaderboardPageClient from './LeaderboardPageClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Leaderboard',
  description: 'See who is earning the most XP on CineHindi this week.',
}

export default function LeaderboardPage() {
  return (
    <main className="min-h-screen bg-background pb-32 pt-24">
      <div className="page-shell max-w-3xl">
        <Link
          href="/"
          className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Back to CineHindi
        </Link>

        <header className="mb-6">
          <p className="eyebrow text-primary">CineHindi</p>
          <h1 className="font-display text-3xl font-bold md:text-4xl">Leaderboard</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            XP comes from watch time — 1 XP per 2 minutes of verified playback, or 1 XP per
            10 minutes from embedded players (up to 6 XP a day).
          </p>
        </header>

        <div className="rounded-2xl border border-white/10 bg-card p-4 sm:p-6">
          <LeaderboardPageClient />
        </div>
      </div>
    </main>
  )
}
