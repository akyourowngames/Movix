'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import MovieCard from './MovieCard'
import type { Movie } from '@/lib/data'
import { useLanguage } from '@/components/LanguageProvider'

interface RelatedCarouselProps {
  title: string
  hindiTitle?: string
  subtitle?: string
  movies: Movie[]
  moreHref?: string
  moreLabel?: string
}

export default function RelatedCarousel({
  title,
  hindiTitle,
  subtitle,
  movies,
  moreHref,
  moreLabel,
}: RelatedCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const { language } = useLanguage()
  const heading = language === 'hi' ? hindiTitle || title : title
  const showSubtitle = language === 'en' && Boolean(subtitle)

  if (movies.length === 0) return null

  const scrollBy = (direction: number) => {
    scrollRef.current?.scrollBy({
      left: direction * 600,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }

  return (
    <section className="mt-14">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-bold text-white md:text-3xl">{heading}</h3>
          {showSubtitle && (
            <p className="mt-1 text-xs text-muted-foreground md:text-sm">{subtitle}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {moreHref && moreLabel && (
            <Link
              href={moreHref}
              className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {moreLabel}
            </Link>
          )}
          <div className="hidden gap-2 md:flex">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              aria-label={`Scroll ${title} left`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              aria-label={`Scroll ${title} right`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="hide-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3 pt-1"
      >
        {movies.map((movie) => (
          <div key={`${movie.mediaType ?? 'movie'}:${movie.id}`} className="snap-start shrink-0">
            <MovieCard movie={movie} type={movie.mediaType ?? 'movie'} />
          </div>
        ))}
      </div>
    </section>
  )
}
