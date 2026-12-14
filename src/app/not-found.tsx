import Image from 'next/image'
import Link from 'next/link'
import { Compass, Film, Search } from 'lucide-react'
import { getImageUrl } from '@/lib/catalog'
import { getCatalogTrending } from '@/lib/tmdb'

interface TrendingItem {
  id: number
  title?: string
  name?: string
  poster_path?: string | null
  vote_average?: number
}

export default async function NotFound() {
  let trending: Array<{ type: 'movie' | 'tv'; item: TrendingItem }> = []

  try {
    const [movies, tv] = await Promise.all([
      getCatalogTrending('movie', 1),
      getCatalogTrending('tv', 1),
    ])
    trending = [
      ...(movies.ok ? (movies.data.results ?? []).slice(0, 6) : []).map((item) => ({
        type: 'movie' as const,
        item: item as TrendingItem,
      })),
      ...(tv.ok ? (tv.data.results ?? []).slice(0, 6) : []).map((item) => ({
        type: 'tv' as const,
        item: item as TrendingItem,
      })),
    ].slice(0, 12)
  } catch {
    trending = []
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-32 pt-28 md:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="text-center">
          <Film className="mx-auto h-20 w-20 text-primary" aria-hidden="true" />
          <h1 className="mt-6 font-display text-6xl font-bold">404</h1>
          <p className="mt-3 text-lg text-white/60">This page slipped off the reel.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Search for a title, or jump into something trending below.
          </p>

          <form action="/search" method="get" className="mx-auto mt-8 flex max-w-md gap-2" role="search">
            <label htmlFor="not-found-search" className="sr-only">
              Search titles
            </label>
            <input
              id="not-found-search"
              name="q"
              type="search"
              placeholder="Search movies and series…"
              className="min-h-11 w-full rounded-full border border-white/15 bg-white/[0.04] px-5 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-black transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
            <Link
              href="/"
              className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-4 text-white/85 transition-colors hover:bg-white/10"
            >
              Home
            </Link>
            <Link
              href="/browse"
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-white/85 transition-colors hover:bg-white/10"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Browse all titles
            </Link>
          </div>
        </div>

        {trending.length > 0 && (
          <section aria-labelledby="not-found-trending" className="mt-16">
            <h2 id="not-found-trending" className="font-display text-2xl font-bold">
              Trending right now
            </h2>
            <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6">
              {trending.map(({ type, item }) => (
                <Link
                  key={`${type}-${item.id}`}
                  href={`/${type}/${item.id}`}
                  className="group min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="relative mb-2 aspect-[2/3] overflow-hidden rounded-lg bg-white/5">
                    {item.poster_path ? (
                      <Image
                        src={getImageUrl(item.poster_path, 'w342')}
                        alt={`${item.title ?? item.name ?? 'Title'} poster`}
                        fill
                        sizes="(max-width: 640px) 30vw, 16vw"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Film className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <p className="truncate text-xs font-medium text-white/80 group-hover:text-primary">
                    {item.title ?? item.name ?? 'Untitled'}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
