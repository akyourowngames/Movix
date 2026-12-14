import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Layers, Star } from 'lucide-react'
import { getImageUrl } from '@/lib/catalog'
import { SITE_NAME, absoluteUrl, serializeJsonLd } from '@/lib/site'
import { getCollectionDetails } from '@/lib/tmdb'

export const revalidate = 86400

interface CollectionPart {
  id: number
  title?: string
  poster_path?: string | null
  release_date?: string
  vote_average?: number
}

interface CollectionData {
  id: number
  name?: string
  overview?: string
  parts?: CollectionPart[]
}

const loadCollection = async (id: string): Promise<CollectionData | null> => {
  try {
    const data = (await getCollectionDetails(id)) as CollectionData | null
    if (!data?.name) return null
    return data
  } catch {
    return null
  }
}

export async function generateMetadata({
  params,
}: {
  params: { id: string }
}): Promise<Metadata> {
  const collection = await loadCollection(params.id)
  if (!collection?.name) {
    return { title: 'Collection not found', robots: { index: false, follow: false } }
  }
  const title = `${collection.name} — All Movies in Order`
  const description = `Every movie in the ${collection.name} franchise on ${SITE_NAME}, in release order with posters, ratings and streaming links.`
  return {
    title,
    description,
    alternates: { canonical: `/collection/${collection.id}` },
    openGraph: { title, description, url: `/collection/${collection.id}`, siteName: SITE_NAME, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function CollectionPage({ params }: { params: { id: string } }) {
  const collection = await loadCollection(params.id)
  if (!collection?.name) notFound()

  const parts = (collection.parts ?? [])
    .filter((part) => part?.id)
    .slice()
    .sort((a, b) => String(a.release_date ?? '').localeCompare(String(b.release_date ?? '')))

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: collection.name,
    url: absoluteUrl(`/collection/${collection.id}`),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: parts.length,
      itemListElement: parts.map((part, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: part.title,
        url: absoluteUrl(`/movie/${part.id}`),
      })),
    },
  }

  return (
    <main className="min-h-screen bg-background pb-32 pt-24">
      <div className="container mx-auto px-4 md:px-6">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
        />
        <Link
          href="/browse"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Browse titles
        </Link>

        <header className="mt-6 flex items-start gap-4">
          <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Layers className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Collection</p>
            <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">{collection.name}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {[`${parts.length} ${parts.length === 1 ? 'movie' : 'movies'}`, collection.overview]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </header>

        {parts.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
            <p className="text-sm text-muted-foreground">No movies in this collection yet.</p>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 lg:gap-6">
            {parts.map((part, index) => (
              <Link
                key={part.id}
                href={`/movie/${part.id}`}
                className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <div className="relative mb-3 aspect-[2/3] overflow-hidden rounded-xl bg-white/5">
                  {part.poster_path ? (
                    <Image
                      src={getImageUrl(part.poster_path, 'w342')}
                      alt={`${part.title ?? 'Movie'} poster`}
                      fill
                      sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 18vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <Layers className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                  <span className="absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{index + 1}
                  </span>
                </div>
                <h2 className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                  {part.title ?? `Movie #${part.id}`}
                </h2>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  {String(part.release_date ?? '').slice(0, 4) || '—'}
                  {typeof part.vote_average === 'number' && part.vote_average > 0 && (
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="h-3 w-3 text-primary" aria-hidden="true" />
                      {part.vote_average.toFixed(1)}
                    </span>
                  )}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
