import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, CalendarDays, ExternalLink, Trophy } from 'lucide-react'
import CountdownChip from '@/components/sports/CountdownChip'
import SportsCover, { SportsLogo } from '@/components/sports/SportsCover'
import SportsPlayer from '@/components/sports/SportsPlayer'
import { Badge } from '@/components/ui/badge'
import { getSportsFeed } from '@/lib/sports/feed-read'
import { formatInstant } from '@/lib/sports/format.mjs'
import {
  bestQuality,
  eventHeading,
  initials,
  sportsBrowseHref,
  uniqueLanguages,
} from '@/lib/sports/present'
import type { SportsFeedResponse } from '@/lib/sports/types'
import { absoluteUrl, serializeJsonLd, SITE_NAME } from '@/lib/site'

export const dynamic = 'force-dynamic'

type SearchParams = Record<string, string | string[] | undefined>

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

const safeDecode = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

async function loadEvent(rawId: string, timeZone?: string) {
  const feed = (await getSportsFeed({ timeZone })) as SportsFeedResponse
  const decoded = safeDecode(rawId)
  const event = feed.events.find(
    (candidate) =>
      candidate.id === rawId ||
      candidate.id === decoded ||
      encodeURIComponent(candidate.id) === rawId,
  )
  return { feed, event }
}

export async function generateMetadata({
  params,
}: {
  params: { id: string }
}): Promise<Metadata> {
  const { event } = await loadEvent(params.id)
  if (!event) return { title: 'Sports event' }

  const heading = eventHeading(event)
  const start = formatInstant(event.start_utc)
  const description = [
    `${heading}${event.league ? ` — ${event.league}` : ''}.`,
    start ? `Starts ${start} IST.` : '',
    `${event.channels.length} channel${event.channels.length === 1 ? '' : 's'} listed.`,
  ]
    .filter(Boolean)
    .join(' ')

  return {
    title: `${heading} — Live Stream`,
    description,
    alternates: { canonical: `/sports/${encodeURIComponent(event.id)}` },
    openGraph: {
      title: `${heading} — Live Stream`,
      description,
      type: 'website',
      url: `/sports/${encodeURIComponent(event.id)}`,
      images: event.cover ? [{ url: event.cover }] : undefined,
    },
  }
}

function TeamRow({
  name,
  logo,
  label,
}: {
  name: string | null
  logo: string | null
  label: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-white/10 bg-black/20 p-3">
      <SportsLogo src={logo} label={label} />
      <span className="min-w-0">
        <span className="eyebrow block">Team</span>
        <span className="block truncate text-sm font-semibold text-white">{name || 'To be announced'}</span>
      </span>
    </div>
  )
}

export default async function SportsEventPage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: SearchParams
}) {
  const tzParam = first(searchParams.tz)
  const { feed, event } = await loadEvent(params.id, tzParam)

  if (!event) notFound()

  const timeZone = feed.timezone
  const heading = eventHeading(event)
  const display = feed.display[event.id] ?? { start: null, end: null }
  const quality = bestQuality(event.channels)
  const languages = uniqueLanguages(event.channels, 6)
  const serverCounts = event.channels.reduce<Record<string, number>>((counts, channel) => {
    const server = channel.name.startsWith('Server 1 ·')
      ? 'Server 1'
      : channel.name.startsWith('Server 2 ·')
        ? 'Server 2'
        : 'Match feeds'
    counts[server] = (counts[server] || 0) + 1
    return counts
  }, {})
  const logo = event.team1_logo || event.team2_logo || null
  const backHref = sportsBrowseHref(tzParam ? timeZone : null)
  const detailUrl = absoluteUrl(`/sports/${encodeURIComponent(event.id)}`)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: heading,
    description: event.league ? `${heading} — ${event.league}` : heading,
    startDate: event.start_utc || undefined,
    endDate: event.end_utc || undefined,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    sport: event.sport || 'Sport',
    url: detailUrl,
    image: event.cover || undefined,
    location: {
      '@type': 'VirtualLocation',
      url: event.event_url || detailUrl,
    },
    competitor: [event.team1, event.team2]
      .filter((team): team is string => Boolean(team))
      .map((team) => ({ '@type': 'SportsTeam', name: team })),
    organizer: {
      '@type': 'Organization',
      name: event.league || SITE_NAME,
    },
  }

  return (
    <main className="min-h-screen bg-background pb-20 pt-24 sm:pt-28">
      <div className="page-shell">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white/70 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Sports
        </Link>

        <header className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <div>
            <div className="flex flex-wrap gap-2">
              {event.sport ? (
                <Badge variant="outline" className="border-white/15 text-white/75">
                  {event.sport}
                </Badge>
              ) : null}
              {event.league ? (
                <Badge variant="secondary" className="bg-white/10 text-white/80">
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  {event.league}
                </Badge>
              ) : null}
              {event.live ? (
                <Badge className="border-transparent bg-red-600 text-white">LIVE</Badge>
              ) : null}
              {quality ? (
                <Badge variant="outline" className="border-primary/40 text-primary">
                  {quality}
                </Badge>
              ) : null}
              {languages.map((language) => (
                <Badge key={language} variant="secondary" className="bg-white/10 text-white/75">
                  {language}
                </Badge>
              ))}
            </div>

            <h1 className="mt-4 font-display text-3xl font-black tracking-tight text-white sm:text-5xl">
              {heading}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {event.league || event.title} · {event.source}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <CountdownChip
                startUtc={event.start_utc}
                endUtc={event.end_utc}
                live={event.live}
                timeZone={timeZone}
              />
              {display.start ? (
                <span className="inline-flex items-center gap-1.5 text-sm text-white/75">
                  <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
                  {display.start}
                </span>
              ) : null}
              {display.end ? (
                <span className="text-sm text-muted-foreground">to {display.end}</span>
              ) : null}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <TeamRow
                name={event.team1}
                logo={event.team1_logo}
                label={initials(event.team1 || heading)}
              />
              <TeamRow
                name={event.team2}
                logo={event.team2_logo}
                label={initials(event.team2 || 'TBD')}
              />
            </div>
          </div>

          <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-muted">
            <SportsCover
              src={event.cover}
              logo={logo}
              alt={`${heading}${event.league ? ` — ${event.league}` : ''}`}
              label={initials(heading)}
            />
          </div>
        </header>

        <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
          <SportsPlayer
            eventId={event.id}
            title={heading}
            channels={event.channels}
            fallbackUrl={event.event_url}
          />

          <aside className="space-y-4">
            <section className="surface-panel rounded-xl p-4" aria-labelledby="event-details-heading">
              <h2 id="event-details-heading" className="text-sm font-semibold text-white">
                Event details
              </h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Sport</dt>
                  <dd className="text-right text-white/85">{event.sport || '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">League</dt>
                  <dd className="max-w-[65%] truncate text-right text-white/85">{event.league || '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Source</dt>
                  <dd className="text-right text-white/85">{event.source}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Start</dt>
                  <dd className="text-right text-white/85">{display.start || 'TBA'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">End</dt>
                  <dd className="text-right text-white/85">{display.end || 'TBA'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Best quality</dt>
                  <dd className="text-right text-white/85">{quality || '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Languages</dt>
                  <dd className="text-right text-white/85">{languages.join(', ') || '—'}</dd>
                </div>
              </dl>
            </section>

            <section className="surface-panel rounded-xl p-4" aria-labelledby="channel-summary-heading">
              <h2 id="channel-summary-heading" className="text-sm font-semibold text-white">
                Channels ({event.channels.length})
              </h2>
              {event.channels.length > 0 ? (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {Object.entries(serverCounts).map(([server, count]) => (
                      <div
                        key={server}
                        className="rounded-lg border border-white/10 bg-black/20 px-3 py-2"
                      >
                        <p className="text-[11px] text-muted-foreground">{server}</p>
                        <p className="text-sm font-semibold text-white">{count} channels</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    Use the player’s channel search and server filter to switch between all feeds.
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">No channel links yet.</p>
              )}
            </section>

            <section className="surface-panel rounded-xl p-4" aria-labelledby="source-note-heading">
              <h2 id="source-note-heading" className="text-sm font-semibold text-white">
                Source
              </h2>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Channels are third-party embeds. Some hosts block framing; if the player stays
                blank, open the source in a new tab.
              </p>
              {event.event_url ? (
                <a
                  href={event.event_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm font-semibold text-white transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open event source
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : null}
            </section>
          </aside>
        </div>
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
    </main>
  )
}
