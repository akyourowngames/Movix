import type { Metadata } from 'next'
import Link from 'next/link'
import { CalendarDays, Radio, Search, SlidersHorizontal } from 'lucide-react'
import SportCard from '@/components/sports/SportCard'
import SportsCarousel from '@/components/sports/SportsCarousel'
import { Badge } from '@/components/ui/badge'
import { getSportsFeed } from '@/lib/sports/feed-read'
import { formatDayHeading, formatDayKey, formatInstant } from '@/lib/sports/format.mjs'
import { onlyHindi } from '@/lib/sports/normalize.mjs'
import { sportsBrowseHref } from '@/lib/sports/present'
import type { SportsEvent, SportsFeedResponse } from '@/lib/sports/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Sports — Live & Upcoming Matches',
  description:
    'Live and upcoming sports streams with Hindi-first filtering, channel quality, and IST match times.',
  alternates: { canonical: '/sports' },
  openGraph: {
    title: 'Sports — Live & Upcoming Matches',
    description: 'Live and upcoming sports streams with Hindi-first filtering.',
    url: '/sports',
    type: 'website',
  },
}

type SearchParams = Record<string, string | string[] | undefined>

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`

export default async function SportsPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const sport = (first(searchParams.sport) || '').trim()
  const query = (first(searchParams.q) || '').trim()
  const hindi = first(searchParams.hindi) === '1'
  const tzParam = first(searchParams.tz)

  const feed = (await getSportsFeed({ timeZone: tzParam })) as SportsFeedResponse
  const sports = Array.from(
    new Set(feed.events.map((event) => event.sport).filter((value): value is string => Boolean(value))),
  ).sort((a, b) => a.localeCompare(b))

  if (sport && !sports.includes(sport)) sports.unshift(sport)

  let events = hindi ? (onlyHindi(feed.events) as SportsEvent[]) : feed.events

  if (sport) events = events.filter((event) => event.sport === sport)

  if (query) {
    const needle = query.toLowerCase()
    events = events.filter((event) => {
      const haystack = [event.team1, event.team2, event.title]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })
  }

  const live = events.filter((event) => event.live)
  const upcoming = events.filter((event) => !event.live)

  const dayGroups = new Map<string, { label: string; events: SportsEvent[] }>()
  for (const event of upcoming) {
    const key = formatDayKey(event.start_utc, feed.timezone)
    const group = dayGroups.get(key) ?? {
      label: formatDayHeading(event.start_utc, feed.timezone),
      events: [],
    }
    group.events.push(event)
    dayGroups.set(key, group)
  }

  const linkTimeZone = tzParam ? feed.timezone : null
  const clearHref = sportsBrowseHref(linkTimeZone)
  const activeFilters = [
    sport ? `sport: ${sport}` : null,
    query ? `search: “${query}”` : null,
    hindi ? 'Hindi only' : null,
  ].filter(Boolean) as string[]
  const updated = formatInstant(feed.generated_at, feed.timezone)

  return (
    <main className="min-h-screen bg-background pb-20 pt-24 sm:pt-28">
      <div className="page-shell">
        <header>
          <p className="eyebrow">Live and upcoming</p>
          <h1 className="mt-2 font-display text-4xl font-black tracking-tight text-white sm:text-5xl">
            Sports
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Live strips first, then the upcoming schedule. Times are shown in{' '}
            <span className="font-semibold text-white/80">{feed.timezone.replace('_', ' ')}</span>
            ; add <code className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">?tz=</code> to
            override.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge className="border-transparent bg-red-600 text-white">
              <Radio className="h-3 w-3" aria-hidden="true" />
              {plural(live.length, 'live')}
            </Badge>
            <Badge variant="secondary" className="bg-white/10 text-white/80">
              <CalendarDays className="h-3 w-3" aria-hidden="true" />
              {plural(upcoming.length, 'upcoming')}
            </Badge>
            {hindi ? (
              <Badge variant="outline" className="border-primary/40 text-primary">
                Hindi only
              </Badge>
            ) : null}
            {sport ? (
              <Badge variant="outline" className="border-white/15 text-white/70">
                {sport}
              </Badge>
            ) : null}
            {query ? (
              <Badge variant="outline" className="border-white/15 text-white/70">
                “{query}”
              </Badge>
            ) : null}
            {updated ? (
              <span className="text-xs text-muted-foreground">Updated {updated}</span>
            ) : null}
          </div>
        </header>

        <form
          action="/sports"
          method="get"
          aria-labelledby="sports-filter-heading"
          className="surface-panel mt-6 rounded-xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sports-filter-heading" className="flex items-center gap-2 text-sm font-semibold text-white">
              <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              Filter matches
            </h2>
            <span className="text-xs text-muted-foreground">
              Filters live in the URL, so they survive reloads.
            </span>
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-[180px_minmax(0,1fr)_auto_auto] lg:items-end">
            <div>
              <label htmlFor="sport" className="mb-1.5 block text-xs font-semibold text-white/70">
                Sport
              </label>
              <select
                id="sport"
                name="sport"
                defaultValue={sport}
                className="min-h-11 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-sm text-white outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30"
              >
                <option value="">All sports</option>
                {sports.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="team-search" className="mb-1.5 block text-xs font-semibold text-white/70">
                Search teams
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40"
                  aria-hidden="true"
                />
                <input
                  id="team-search"
                  name="q"
                  type="search"
                  defaultValue={query}
                  placeholder="e.g. India, Australia, Arsenal"
                  className="min-h-11 w-full rounded-lg border border-white/15 bg-black/30 pl-9 pr-3 text-sm text-white outline-none transition-colors placeholder:text-white/50 focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div className="flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-black/20 px-3">
              <input
                id="hindi-only"
                name="hindi"
                type="checkbox"
                value="1"
                defaultChecked={hindi}
                className="h-4 w-4 accent-primary"
              />
              <label htmlFor="hindi-only" className="text-sm font-medium text-white">
                Hindi only
              </label>
            </div>

            {tzParam ? <input type="hidden" name="tz" value={feed.timezone} /> : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Apply
              </button>
              <Link
                href={clearHref}
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-white/75 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Clear
              </Link>
            </div>
          </div>
        </form>

        {live.length === 0 && upcoming.length === 0 ? (
          <section
            aria-labelledby="sports-empty-heading"
            className="mt-8 rounded-2xl border border-dashed border-white/15 bg-card/40 px-6 py-14 text-center"
          >
            <h2 id="sports-empty-heading" className="font-display text-2xl font-bold text-white">
              No matches found
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              {activeFilters.length > 0
                ? `Nothing in the current feed matches ${activeFilters.join(', ')}. Try clearing a filter.`
                : 'The sports feed is empty right now. It will repopulate after the next successful crawl.'}
            </p>
            <Link
              href={clearHref}
              className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Clear filters
            </Link>
          </section>
        ) : (
          <>
            {live.length > 0 ? (
              <SportsCarousel
                headingId="live-heading"
                eyebrow="On now"
                title="Live now"
                countLabel={plural(live.length, 'match', 'matches')}
                ariaLabel="Live matches, scroll horizontally"
              >
                {live.map((event) => (
                  <div
                    key={event.id}
                    className="w-[min(82vw,340px)] shrink-0 snap-start sm:w-[340px] lg:w-[360px]"
                  >
                    <SportCard event={event} timeZone={feed.timezone} className="h-full" />
                  </div>
                ))}
              </SportsCarousel>
            ) : (
              <section aria-labelledby="live-heading" className="mt-8">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="eyebrow">On now</p>
                    <h2 id="live-heading" className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                      Live now
                    </h2>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {plural(live.length, 'match', 'matches')}
                  </span>
                </div>
                <p className="mt-4 rounded-xl border border-dashed border-white/15 p-6 text-sm text-muted-foreground">
                  No matches are live right now.
                </p>
              </section>
            )}

            <section aria-labelledby="upcoming-heading" className="mt-10">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="eyebrow">Schedule</p>
                  <h2 id="upcoming-heading" className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                    Upcoming
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  {plural(upcoming.length, 'match', 'matches')}
                </span>
              </div>

              {upcoming.length > 0 ? (
                <div className="mt-6 space-y-8">
                  {Array.from(dayGroups.entries()).map(([key, group]) => (
                    <section key={key} aria-labelledby={`day-${key}`}>
                      <h3 id={`day-${key}`} className="font-sans text-sm font-bold uppercase tracking-[0.16em] text-white/70">
                        {group.label}
                      </h3>
                      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {group.events.map((event) => (
                          <SportCard key={event.id} event={event} timeZone={feed.timezone} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-white/15 p-6 text-sm text-muted-foreground">
                  No upcoming matches for these filters.
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}
