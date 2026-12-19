import { Suspense } from 'react'
import type { Metadata } from 'next'
import { getMovieDetails } from '@/lib/tmdb'
import { getImageUrl } from '@/lib/catalog'
import VideoPlayer from '@/components/VideoPlayer'
import PlayerGate from '@/components/auth/PlayerGate'
import RelatedRails from '@/components/RelatedRails'
import WatchPartyLauncher from '@/components/WatchPartyLauncher'
import TrailerButton from '@/components/TrailerButton'
import TrackView from '@/components/TrackView'
import { Star, Clock, Calendar, Users, Play, Download, Layers } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { genreByTmdbId, genrePath } from '@/lib/genres'
import { SITE_NAME, SITE_URL, absoluteUrl, serializeJsonLd } from '@/lib/site'
import {
  pickTrailers,
  pickPrimaryTrailer,
  trailerEmbedUrl,
  trailerThumbnail,
} from '@/lib/trailers'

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
  const movie = await getMovieDetails(params.id)

  if (!movie || movie.success === false || movie.status_code === 34) {
    return {
      title: 'Title not found',
      robots: { index: false, follow: false },
    }
  }

  const year = typeof movie.release_date === 'string' ? movie.release_date.slice(0, 4) : ''
  const title = `${movie.title}${year ? ` (${year})` : ''} — Synopsis, Cast & Streaming`
  const description = trimDescription(
    movie.overview,
    `Overview, cast, ratings and streaming options for ${movie.title} on ${SITE_NAME}.`
  )
  const image = movie.backdrop_path
    ? getImageUrl(movie.backdrop_path, 'w1280')
    : movie.poster_path
      ? getImageUrl(movie.poster_path, 'w500')
      : undefined
  const genres = (movie.genres || []).map((genre: { name: string }) => genre.name)

  return {
    title,
    description,
    keywords: [movie.title, ...genres, 'watch online', SITE_NAME].filter(Boolean),
    alternates: { canonical: `/movie/${params.id}` },
    openGraph: {
      type: 'video.movie',
      title,
      description,
      url: `/movie/${params.id}`,
      siteName: SITE_NAME,
      images: image ? [{ url: image, alt: `${movie.title} artwork` }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: image ? [image] : undefined,
    },
  }
}

export default async function MoviePage({ params, searchParams }: { params: { id: string }; searchParams?: { server?: string | string[] } }) {
  const movie = await getMovieDetails(params.id)

    const cast = movie.credits?.cast?.slice(0, 6) || []
    const similar = movie.similar?.results?.slice(0, 12) || []
    const trailers = pickTrailers(movie.videos)
    const primaryTrailer = pickPrimaryTrailer(trailers, 'en')
    const franchise = (movie as {
      belongs_to_collection?: { id: number; name: string } | null
    }).belongs_to_collection

    interface Genre {
      id: number
      name: string
    }

    interface CastMember {
      id: number
      name: string
      character: string
      profile_path: string | null
    }

    interface SimilarMovie {
      id: number
      title: string
      poster_path: string | null
      vote_average: number
    }

    const releaseDate = movie.release_date ? new Date(movie.release_date) : null
    const releaseYear = releaseDate && Number.isFinite(releaseDate.getTime())
      ? releaseDate.getFullYear()
      : null

    const genres = movie.genres || []
    const isAnime = movie.original_language === 'ja' && genres.some((genre: Genre) => genre.id === 16)
    const poster = movie.poster_path ? getImageUrl(movie.poster_path, 'w500') : undefined
    const backdrop = movie.backdrop_path ? getImageUrl(movie.backdrop_path, 'w1280') : undefined
    const directors = (movie.credits?.crew || [])
      .filter((person: { job?: string }) => person.job === 'Director')
      .slice(0, 2)
      .map((person: { name: string }) => ({ '@type': 'Person', name: person.name }))

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Movie',
          name: movie.title,
          alternateName:
            movie.original_title && movie.original_title !== movie.title
              ? movie.original_title
              : undefined,
          description: movie.overview || undefined,
          image: [backdrop, poster].filter((value): value is string => Boolean(value)),
          datePublished: movie.release_date || undefined,
          genre: genres.map((genre: Genre) => genre.name),
          inLanguage: movie.original_language || undefined,
          url: absoluteUrl(`/movie/${movie.id}`),
          duration: movie.runtime ? `PT${movie.runtime}M` : undefined,
          sameAs: [`https://www.themoviedb.org/movie/${movie.id}`],
          director: directors.length > 0 ? directors : undefined,
          actor: cast.map((person: CastMember) => ({
            '@type': 'Person',
            name: person.name,
          })),
          aggregateRating:
            movie.vote_count > 0
              ? {
                  '@type': 'AggregateRating',
                  ratingValue: Number(movie.vote_average.toFixed(1)),
                  ratingCount: movie.vote_count,
                  bestRating: 10,
                  worstRating: 0,
                }
              : undefined,
          ...(primaryTrailer
            ? {
                trailer: {
                  '@type': 'VideoObject',
                  name: primaryTrailer.name,
                  description: `Official trailer for ${movie.title}`,
                  thumbnailUrl: trailerThumbnail(primaryTrailer.key),
                  uploadDate: primaryTrailer.publishedAt || new Date().toISOString(),
                  embedUrl: trailerEmbedUrl(primaryTrailer.key, false),
                },
              }
            : {}),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Movies',
              item: `${SITE_URL}/browse?type=movie`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: movie.title,
              item: absoluteUrl(`/movie/${movie.id}`),
            },
          ],
        },
      ],
    }

  return (
    <main className="min-h-screen bg-background pt-20 pb-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <TrackView
        id={movie.id}
        type="movie"
        title={movie.title}
        poster={movie.poster_path}
        genres={movie.genres?.map((genre: Genre) => genre.id) || []}
        language={movie.original_language}
      />
      {/* Backdrop */}
      {movie.backdrop_path && (
        <div className="absolute top-0 left-0 w-full h-[42vh] sm:h-[50vh] md:h-[70vh] overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/60 to-background z-10" />
          <Image
            src={getImageUrl(movie.backdrop_path, 'w1280')}
            alt={movie.title}
            fill
            sizes="100vw"
            className="object-cover"
            priority
          />
        </div>
      )}

      <div className="page-shell relative z-20 pt-24 sm:pt-32 md:pt-36">
        <div className="mb-8 grid min-w-0 gap-5 sm:mb-12 sm:gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Poster */}
          <div className="flex min-w-0 justify-center md:justify-start">
            <div className="relative flex aspect-[2/3] w-32 items-center justify-center overflow-hidden rounded-lg bg-white/5 sm:w-56 md:w-full">
              {movie.poster_path ? (
                <Image
                  src={getImageUrl(movie.poster_path)}
                  alt={`${movie.title} poster`}
                  fill
                  sizes="(max-width: 640px) 192px, (max-width: 768px) 224px, (max-width: 1024px) 280px, 320px"
                  className="rounded-xl object-cover shadow-2xl"
                  priority
                />
              ) : (
                <div className="flex flex-col items-center gap-2 px-4 text-center text-muted-foreground">
                  <Star className="h-8 w-8" aria-hidden="true" />
                  <span className="text-xs">Poster unavailable</span>
                </div>
              )}
            </div>
          </div>

          {/* Details */}
          <div className="min-w-0 space-y-5 sm:space-y-6">
            <div>
              <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold mb-3">{movie.title}</h1>
              {movie.original_title !== movie.title && (
                <p className="text-xl text-muted-foreground md:text-2xl">{movie.original_title}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 md:gap-6 text-sm">
              <div className="flex items-center gap-2">
                <Star className="w-5 h-5 fill-primary text-primary" />
                <span className="font-bold">{Number.isFinite(movie.vote_average) ? movie.vote_average.toFixed(1) : '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-white/60" />
                <span>{releaseYear ?? 'Release date unavailable'}</span>
              </div>
              {movie.runtime && (
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-white/60" />
                  <span>{Math.floor(movie.runtime / 60)}h {movie.runtime % 60}m</span>
                </div>
              )}
            </div>

            <div className="flex gap-2 flex-wrap">
              {movie.genres?.map((genre: Genre) => {
                const linkedGenre = genreByTmdbId(genre.id)
                return linkedGenre ? (
                  <Link
                    key={genre.id}
                    href={genrePath(linkedGenre)}
                    className="px-3 py-1 bg-white/10 rounded-full text-sm backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    {genre.name}
                  </Link>
                ) : (
                  <span
                    key={genre.id}
                    className="px-3 py-1 bg-white/10 rounded-full text-sm backdrop-blur-sm"
                  >
                    {genre.name}
                  </span>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              <a
                href="#player"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:px-5"
              >
                <Play className="h-4 w-4 fill-current" />
                <span className="lang-en">Watch Now</span>
                <span className="lang-hi">अभी देखें</span>
              </a>
              <Link
                href={`/downloads/movie/${params.id}`}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-sm font-bold text-white transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:px-5"
              >
                <Download className="h-4 w-4" />
                <span className="lang-en">Download</span>
                <span className="lang-hi">डाउनलोड</span>
              </Link>
              <TrailerButton
                trailers={trailers}
                title={movie.title}
                className="w-full justify-center sm:w-auto"
              />
              <WatchPartyLauncher
                movieId={params.id}
                title={movie.title}
                backdropPath={movie.backdrop_path}
                fullWidth
              />
            </div>

            {franchise && (
              <Link
                href={`/collection/${franchise.id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-white/85 transition-colors hover:border-primary/40 hover:bg-white/[0.06]"
              >
                <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
                Part of <strong className="font-semibold text-white">{franchise.name}</strong>
                <span aria-hidden="true">→</span>
              </Link>
            )}

            {movie.overview ? (
              <p className="text-white/80 leading-relaxed text-sm md:text-base">{movie.overview}</p>
            ) : (
              <p className="text-muted-foreground leading-relaxed text-sm md:text-base">No synopsis is available for this movie yet.</p>
            )}

            {/* Cast */}
            {cast.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <Users className="w-5 h-5 text-primary" />
                  <h2 className="font-display text-lg md:text-xl font-bold">
                    <span className="lang-en">Cast</span>
                    <span className="lang-hi">कलाकार</span>
                  </h2>
                </div>
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <div className="flex w-full min-w-0 max-w-full gap-4 overflow-x-auto overscroll-x-contain pb-2 px-4 md:px-0">
                  {cast.map((person: CastMember) => (
                    <Link
                      key={person.id}
                      href={`/person/${person.id}`}
                      aria-label={`View ${person.name} filmography`}
                      className="group w-20 min-w-20 flex-none rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <div className="w-20 h-20 rounded-full overflow-hidden mb-2 bg-white/5 relative ring-0 transition-shadow group-hover:ring-2 group-hover:ring-primary/60">
                        {person.profile_path ? (
                          <Image
                            src={getImageUrl(person.profile_path, 'w500')}
                            alt={person.name}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/40">
                            <Users className="w-8 h-8" />
                          </div>
                        )}
                      </div>
                      <p className="text-xs font-medium w-20 truncate transition-colors group-hover:text-primary">{person.name}</p>
                      <p className="w-20 truncate text-xs text-muted-foreground">{person.character}</p>
                    </Link>
                  ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Video Player */}
        <div id="player" className="scroll-mt-28">
          <PlayerGate>
            <VideoPlayer tmdbId={params.id} imdbId={movie.external_ids?.imdb_id} type="movie" title={movie.title} isAnime={isAnime} initialServerId={typeof searchParams?.server === 'string' ? searchParams.server : undefined} />
          </PlayerGate>
        </div>

        <Suspense fallback={null}>
          <RelatedRails
            mediaType="movie"
            id={movie.id}
            cast={cast.map((person: CastMember) => ({ id: person.id, name: person.name }))}
            genres={genres.map((genre: Genre) => ({ id: genre.id, name: genre.name }))}
          />
        </Suspense>

        {/* Similar Movies */}
        {similar.length > 0 && (
          <div className="mt-16">
            <h3 className="font-display text-3xl font-bold mb-8">
              <span className="lang-en">Similar Movies</span>
              <span className="lang-hi">समान फिल्में</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
              {similar.map((m: SimilarMovie) => (
                <Link
                  key={m.id}
                  href={`/movie/${m.id}`}
                  aria-label={`View ${m.title}`}
                  className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <div className="group cursor-pointer">
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden mb-3 bg-white/5">
                      {m.poster_path ? (
                        <Image
                          src={getImageUrl(m.poster_path)}
                          alt={`${m.title} poster`}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 16vw"
                          className="object-cover transition-transform duration-300 group-hover:scale-110"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-muted-foreground">
                          <Star className="h-8 w-8" aria-hidden="true" />
                        </div>
                      )}
                      <div className="absolute top-2 right-2 flex items-center gap-1 bg-black/80 px-2 py-1 rounded">
                        <Star className="w-3 h-3 fill-primary text-primary" />
                        <span className="text-xs font-bold">{Number.isFinite(m.vote_average) ? m.vote_average.toFixed(1) : '—'}</span>
                      </div>
                    </div>
                    <h4 className="font-medium text-sm line-clamp-2 group-hover:text-primary transition-colors">
                      {m.title}
                    </h4>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
