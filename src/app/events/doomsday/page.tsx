import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, Clock3, Languages, Timer } from 'lucide-react'
import DoomsdayTakeover from '@/components/events/DoomsdayTakeover'
import { DOOMSDAY_EVENT } from '@/lib/events/doomsday'

const title = 'Avengers: Doomsday — Pre-Release Takeover'

export const metadata: Metadata = {
  title,
  description:
    'Avengers: Doomsday releases in India on December 17, 2026, with shows from 12:01 AM IST. Watch the final trailer and set your release alert.',
  alternates: { canonical: '/events/doomsday' },
  openGraph: {
    title,
    description:
      'India gets Avengers: Doomsday first. Countdown to the 12:01 AM IST first show and watch the final trailer.',
    url: '/events/doomsday',
    images: [{ url: DOOMSDAY_EVENT.heroImage, width: 1280, height: 720 }],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description: 'India gets Avengers: Doomsday first — countdown to the 12:01 AM IST first show.',
    images: [DOOMSDAY_EVENT.heroImage],
  },
}

const facts = [
  {
    icon: CalendarDays,
    label: 'India release',
    value: 'Thursday, Dec 17, 2026',
    note: 'One day before the global release',
  },
  {
    icon: Clock3,
    label: 'First show',
    value: '12:01 AM IST',
    note: 'Shows run through the day',
  },
  {
    icon: Languages,
    label: 'Languages',
    value: 'English · Hindi · Tamil · Telugu',
    note: 'India-wide theatrical release',
  },
  {
    icon: Timer,
    label: 'Runtime',
    value: '2h 32m',
    note: 'Marvel Studios',
  },
]

export default function DoomsdayEventPage() {
  return (
    <main className="min-h-screen bg-background pb-20">
      <DoomsdayTakeover variant="page" />

      <div className="page-shell space-y-10 py-10 md:py-14">
        <section aria-labelledby="doomsday-trailer-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow text-emerald-200/80">Official trailer</p>
              <h2 id="doomsday-trailer-heading" className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
                Final Trailer
              </h2>
            </div>
            <Link
              href="/events"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All events
            </Link>
          </div>
          <div className="overflow-hidden rounded-2xl border border-emerald-900/70 bg-black">
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${DOOMSDAY_EVENT.trailerKey}?rel=0&modestbranding=1`}
                title="Avengers: Doomsday — Final Trailer"
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="doomsday-release-heading">
          <h2 id="doomsday-release-heading" className="font-display text-2xl font-semibold text-white sm:text-3xl">
            India release intel
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            India gets Avengers: Doomsday a day early. Bookings are open for shows starting at 12:01 AM IST on
            December 17, in English, Hindi, Tamil and Telugu.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {facts.map((fact) => (
              <div
                key={fact.label}
                className="rounded-xl border border-emerald-900/70 bg-[#041710]/60 p-4 transition-colors hover:border-emerald-800"
              >
                <fact.icon className="h-5 w-5 text-emerald-200/80" aria-hidden="true" />
                <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200/60">
                  {fact.label}
                </p>
                <p className="mt-1 text-sm font-semibold text-white">{fact.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{fact.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-8">
          <Link
            href={`/movie/${DOOMSDAY_EVENT.tmdbId}`}
            className="flex min-h-12 items-center gap-2 rounded-full bg-[#14532d] px-6 py-3 text-sm font-bold text-emerald-50 transition-colors hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Open movie page
          </Link>
          <p className="text-sm text-muted-foreground">
            MCU rewatch? Start with the Infinity Saga on the movie page while the clock runs down.
          </p>
        </section>
      </div>
    </main>
  )
}
