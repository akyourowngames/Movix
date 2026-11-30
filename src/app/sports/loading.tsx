import { MediaSkeleton } from '@/components/ui/MediaSkeleton'

export default function Loading() {
  return (
    <main className="min-h-screen bg-background pb-20 pt-24 sm:pt-28">
      <div className="page-shell">
        <span className="sr-only">Loading sports feed</span>
        <div className="skeleton-surface h-3 w-28 rounded" aria-hidden="true" />
        <div className="skeleton-surface mt-3 h-12 w-56 rounded" aria-hidden="true" />
        <div className="skeleton-surface mt-4 h-4 w-full max-w-2xl rounded" aria-hidden="true" />

        <div className="surface-panel mt-6 rounded-xl p-4 sm:p-5" aria-hidden="true">
          <div className="skeleton-surface h-5 w-36 rounded" />
          <div className="mt-4 grid gap-3 lg:grid-cols-[180px_minmax(0,1fr)_auto_auto]">
            <div className="skeleton-surface h-11 rounded-lg" />
            <div className="skeleton-surface h-11 rounded-lg" />
            <div className="skeleton-surface h-11 w-32 rounded-lg" />
            <div className="skeleton-surface h-11 w-40 rounded-lg" />
          </div>
        </div>

        <div className="mt-8" aria-hidden="true">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="skeleton-surface h-3 w-20 rounded" />
              <div className="skeleton-surface mt-2 h-8 w-40 rounded" />
            </div>
            <div className="flex items-center gap-3">
              <div className="skeleton-surface h-3 w-20 rounded" />
              <div className="hidden gap-2 md:flex">
                <div className="skeleton-surface h-10 w-10 rounded-full" />
                <div className="skeleton-surface h-10 w-10 rounded-full" />
              </div>
            </div>
          </div>
          <div className="hide-scrollbar -mx-4 mt-4 flex gap-4 overflow-hidden px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="w-[min(82vw,340px)] flex-none sm:w-[340px] lg:w-[360px]"
              >
                <div className="skeleton-surface aspect-video rounded-xl" />
                <div className="skeleton-surface mt-3 h-4 w-4/5 rounded" />
                <div className="skeleton-surface mt-2 h-3 w-2/5 rounded" />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10">
          <div className="skeleton-surface mb-2 h-3 w-20 rounded" aria-hidden="true" />
          <div className="skeleton-surface mb-6 h-8 w-44 rounded" aria-hidden="true" />
          <MediaSkeleton variant="landscape" count={6} label="Loading upcoming matches" />
        </div>
      </div>
    </main>
  )
}
