import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { Calendar, MapPin, Users } from 'lucide-react'
import { getImageUrl } from '@/lib/catalog'
import { getPersonDetails } from '@/lib/tmdb'
import { getPersonFilmography, type PersonDetails } from '@/lib/relatedContent'
import RelatedCarousel from '@/components/RelatedCarousel'
import { SITE_NAME, absoluteUrl, serializeJsonLd } from '@/lib/site'

const trimDescription = (text: string | undefined, fallback: string) => {
  const clean = (text || fallback).replace(/\s+/g, ' ').trim()
  if (clean.length <= 158) return clean
  return `${clean.slice(0, 155).replace(/\s+\S*$/, '')}…`
}

export async function generateMetadata({
  params,
}: {
  params: { id: string }
}): Promise<Metadata> {
  const person = (await getPersonDetails(params.id)) as PersonDetails | null

  if (!person || !person.name) {
    return { title: 'Person not found', robots: { index: false, follow: false } }
  }

  const title = `${person.name} — Movies & Web Series`
  const description = trimDescription(
    person.biography,
    `Browse movies and web series featuring ${person.name} on ${SITE_NAME}.`
  )
  const image = person.profile_path
    ? getImageUrl(person.profile_path, 'w500')
    : undefined

  return {
    title,
    description,
    alternates: { canonical: `/person/${params.id}` },
    openGraph: {
      type: 'profile',
      title,
      description,
      url: `/person/${params.id}`,
      siteName: SITE_NAME,
      images: image ? [{ url: image, alt: person.name }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: image ? [image] : undefined,
    },
  }
}

export default async function PersonPage({ params }: { params: { id: string } }) {
  const person = (await getPersonDetails(params.id)) as PersonDetails | null
  if (!person || !person.name) notFound()

  const { movies, shows } = await getPersonFilmography(params.id)
  const hasCredits = movies.length > 0 || shows.length > 0

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: person.name,
    description: person.biography || undefined,
    image: person.profile_path ? getImageUrl(person.profile_path, 'w500') : undefined,
    url: absoluteUrl(`/person/${person.id}`),
    jobTitle: person.known_for_department || undefined,
    sameAs: [`https://www.themoviedb.org/person/${person.id}`],
  }

  return (
    <main className="min-h-screen bg-background pb-24 pt-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <div className="page-shell">
        <div className="grid gap-8 md:grid-cols-[200px_minmax(0,1fr)] md:gap-10">
          <div className="mx-auto w-40 md:mx-0 md:w-full">
            <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-white/5">
              {person.profile_path ? (
                <Image
                  src={getImageUrl(person.profile_path, 'w500')}
                  alt={`${person.name} portrait`}
                  fill
                  sizes="(max-width: 768px) 160px, 200px"
                  className="object-cover"
                  priority
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                  <Users className="h-10 w-10" aria-hidden="true" />
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Filmography
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-foreground sm:text-4xl">
              {person.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              {person.known_for_department && (
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-foreground/80">
                  {person.known_for_department}
                </span>
              )}
              {person.birthday && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  {person.birthday}
                </span>
              )}
              {person.place_of_birth && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {person.place_of_birth}
                </span>
              )}
            </div>

            {person.biography && (
              <p className="mt-4 line-clamp-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {person.biography}
              </p>
            )}

            {!hasCredits && (
              <p className="mt-6 text-sm text-muted-foreground">
                No movies or web series are listed for {person.name} yet.
              </p>
            )}
          </div>
        </div>

        <RelatedCarousel
          title="Movies"
          hindiTitle="फिल्में"
          subtitle={`Movies featuring ${person.name}`}
          movies={movies}
        />
        <RelatedCarousel
          title="Web Series"
          hindiTitle="वेब सीरीज़"
          subtitle={`Series featuring ${person.name}`}
          movies={shows}
        />
      </div>
    </main>
  )
}
