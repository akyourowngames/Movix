import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { DOOMSDAY_EVENT, isDoomsdayTakeoverActive } from '@/lib/events/doomsday'

export const metadata: Metadata = {
  title: 'Events — Pre-Release Takeovers',
  description: 'Limited-time pre-release takeovers and countdowns for the biggest releases.',
  alternates: { canonical: '/events' },
}

export default function EventsPage() {
  const active = isDoomsdayTakeoverActive()

  return (
    <main className="min-h-screen bg-background pb-20 pt-28 md:pt-32">
      <div className="page-shell">
        <p className="eyebrow text-emerald-200/80">Events</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-white sm:text-4xl">
          Pre-release takeovers
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Limited-time countdowns for the biggest theatrical releases. Set an alert and catch the trailer
          before the first show.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/events/doomsday"
            className="group overflow-hidden rounded-2xl border border-emerald-900/70 bg-[#041710]/60 transition-colors hover:border-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            <div className="relative aspect-video overflow-hidden">
              <Image
                src={DOOMSDAY_EVENT.heroImage}
                alt="Avengers: Doomsday"
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="object-cover object-center transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#020604] via-transparent to-transparent" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(2,6,4,0.98)_0%,rgba(2,6,4,0.75)_22%,transparent_48%)]" />
              <span className="absolute left-3 top-3 rounded-full border border-emerald-800 bg-[#041710]/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200/80">
                {active ? 'Takeover live' : 'In theaters'}
              </span>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200/60">
                {DOOMSDAY_EVENT.releaseLabel}
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-white">
                {DOOMSDAY_EVENT.title}
              </h2>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                Countdown to the 12:01 AM IST first show, final trailer and release intel.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-200/80">
                Open event
                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </Link>
        </div>
      </div>
    </main>
  )
}
