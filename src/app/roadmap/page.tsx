import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, MessageSquareHeart, Sparkles } from 'lucide-react'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { fetchRoadmap } from '@/lib/roadmapServer'
import { EMPTY_ROADMAP } from '@/lib/roadmap'
import RoadmapBoard from '@/components/roadmap/RoadmapBoard'
import YourRequestsPanel from '@/components/roadmap/YourRequestsPanel'
import FeedbackTrigger from '@/components/feedback/FeedbackTrigger'
import { SITE_NAME } from '@/lib/site'

export const dynamic = 'force-dynamic'

const title = 'Feedback roadmap'

export const metadata: Metadata = {
  title,
  description: `See what CineHindi is building next, vote on requests, and follow the features shaped by user feedback.`,
  alternates: { canonical: '/roadmap' },
  openGraph: {
    title: `${title} · ${SITE_NAME}`,
    description: 'Vote on what ships next and follow feedback-driven updates.',
    url: '/roadmap',
    siteName: SITE_NAME,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${title} · ${SITE_NAME}`,
    description: 'Vote on what ships next and follow feedback-driven updates.',
  },
}

export default async function RoadmapPage() {
  const supabase = createServerSupabaseClient()
  const roadmap = await fetchRoadmap({ limit: 100 })
  let signedIn = false
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    signedIn = Boolean(user)
  }

  return (
    <main className="min-h-screen bg-background pb-28 pt-24">
      <div className="page-shell max-w-6xl">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-white/55 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to browsing
        </Link>

        <header className="mt-6 border-b border-white/10 pb-8 sm:mt-8 sm:pb-10">
          <p className="eyebrow flex items-center gap-1.5 text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Public roadmap
          </p>
          <h1 className="mt-2 max-w-3xl font-display text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
            You ask. We build.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            Every idea you send lands in the feedback inbox. The best ones get triaged, published
            here for a vote, and marked shipped when they go live — with your words kept private.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <FeedbackTrigger className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
              Share an idea
            </FeedbackTrigger>
            <span className="text-xs text-white/45">
              Upvotes are anonymous. Show your name only if you want a reply.
            </span>
          </div>
        </header>

        <div className="mt-8 space-y-12 sm:mt-10">
          <RoadmapBoard initial={roadmap ?? EMPTY_ROADMAP} signedIn={signedIn} />
          {signedIn ? <YourRequestsPanel /> : null}
        </div>
      </div>
    </main>
  )
}
