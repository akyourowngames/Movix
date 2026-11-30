'use client'

import { useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface SportsCarouselProps {
  headingId: string
  eyebrow: string
  title: string
  countLabel: string
  ariaLabel: string
  children: ReactNode
}

export default function SportsCarousel({
  headingId,
  eyebrow,
  title,
  countLabel,
  ariaLabel,
  children,
}: SportsCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  const scroll = (direction: -1 | 1) => {
    const element = scrollRef.current
    if (!element) return
    const amount = Math.max(320, Math.round(element.clientWidth * 0.8))
    element.scrollBy({
      left: direction * amount,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    })
  }

  return (
    <section aria-labelledby={headingId} className="group relative mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2
            id={headingId}
            className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl"
          >
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{countLabel}</span>
          <div className="hidden gap-2 md:flex">
            <button
              type="button"
              onClick={() => scroll(-1)}
              aria-label={`Scroll ${title} left`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              aria-label={`Scroll ${title} right`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative -mx-4 mt-4 overflow-hidden sm:-mx-6 lg:-mx-10">
        <div className="pointer-events-none absolute left-0 top-0 z-10 h-full w-8 bg-gradient-to-r from-background to-transparent" />
        <div className="pointer-events-none absolute right-0 top-0 z-10 h-full w-8 bg-gradient-to-l from-background to-transparent" />

        <div
          ref={scrollRef}
          role="region"
          aria-label={ariaLabel}
          tabIndex={0}
          className="hide-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-6 lg:px-10"
        >
          {children}
        </div>
      </div>
    </section>
  )
}
