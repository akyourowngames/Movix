import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import CountdownChip from '@/components/sports/CountdownChip'
import SportsCover from '@/components/sports/SportsCover'
import {
  bestQuality,
  eventHeading,
  extraLanguageCount,
  initials,
  sportsEventHref,
  uniqueLanguages,
} from '@/lib/sports/present'
import type { SportsEvent } from '@/lib/sports/types'
import { cn } from '@/lib/utils'

interface SportCardProps {
  event: SportsEvent
  timeZone: string
  className?: string
}

export default function SportCard({ event, timeZone, className }: SportCardProps) {
  const heading = eventHeading(event)
  const quality = bestQuality(event.channels)
  const languages = uniqueLanguages(event.channels)
  const extraLanguages = extraLanguageCount(event.channels)
  const logo = event.team1_logo || event.team2_logo || null
  const href = sportsEventHref(event.id, timeZone)
  const liveLabel = event.live ? ', live now' : ''

  return (
    <article
      className={cn(
        'group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-card transition-colors hover:border-primary/45',
        className,
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-muted">
        <SportsCover
          src={event.cover}
          logo={logo}
          alt={`${heading}${event.league ? ` — ${event.league}` : ''}`}
          label={initials(heading)}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3">
          <span>
            {event.live ? (
              <Badge className="border-transparent bg-red-600 text-white" aria-label="Live now">
                <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                LIVE
              </Badge>
            ) : null}
          </span>
          <span>
            {quality ? (
              <Badge variant="outline" className="border-white/15 bg-black/70 text-white">
                {quality}
              </Badge>
            ) : null}
          </span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 to-transparent" />
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="eyebrow">{event.sport || 'Sports'}</span>
          <CountdownChip
            startUtc={event.start_utc}
            endUtc={event.end_utc}
            live={event.live}
            timeZone={timeZone}
          />
        </div>

        <h3 className="mt-2 line-clamp-2 font-sans text-base font-semibold leading-6 text-white">
          {heading}
        </h3>
        <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
          {event.league || event.title}
        </p>

        {(languages.length > 0 || extraLanguages > 0) && (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
            {languages.map((language) => (
              <Badge key={language} variant="secondary" className="bg-white/10 text-white/75">
                {language}
              </Badge>
            ))}
            {extraLanguages > 0 ? (
              <Badge variant="outline" className="border-white/15 text-white/60">
                +{extraLanguages}
              </Badge>
            ) : null}
          </div>
        )}
      </div>

      <Link
        href={href}
        prefetch={false}
        aria-label={`View ${heading}${liveLabel}${
          event.league ? `, ${event.league}` : ''
        }, ${event.live ? 'live now' : 'match details'}`}
        className="absolute inset-0 z-20 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      />
    </article>
  )
}
