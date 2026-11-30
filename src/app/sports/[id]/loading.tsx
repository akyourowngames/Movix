export default function Loading() {
  return (
    <main
      className="min-h-screen bg-background pb-20 pt-24 sm:pt-28"
      aria-busy="true"
    >
      <div className="page-shell">
        <span className="sr-only">Loading sports event</span>
        <div className="skeleton-surface h-5 w-20 rounded" aria-hidden="true" />

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div>
            <div className="flex gap-2" aria-hidden="true">
              <div className="skeleton-surface h-5 w-20 rounded-full" />
              <div className="skeleton-surface h-5 w-32 rounded-full" />
            </div>
            <div className="skeleton-surface mt-4 h-12 w-4/5 rounded" aria-hidden="true" />
            <div className="skeleton-surface mt-2 h-4 w-1/2 rounded" aria-hidden="true" />
            <div className="skeleton-surface mt-4 h-6 w-40 rounded-full" aria-hidden="true" />
            <div className="mt-6 grid gap-3 sm:grid-cols-2" aria-hidden="true">
              <div className="skeleton-surface h-20 rounded-lg" />
              <div className="skeleton-surface h-20 rounded-lg" />
            </div>
          </div>
          <div className="skeleton-surface aspect-video rounded-xl" aria-hidden="true" />
        </div>

        <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="surface-panel rounded-xl p-4" aria-hidden="true">
            <div className="skeleton-surface h-5 w-32 rounded" />
            <div className="skeleton-surface mt-4 aspect-video rounded-lg" />
            <div className="skeleton-surface mt-4 h-11 w-full rounded-lg" />
          </div>
          <div className="space-y-4" aria-hidden="true">
            <div className="skeleton-surface h-48 rounded-xl" />
            <div className="skeleton-surface h-40 rounded-xl" />
          </div>
        </div>
      </div>
    </main>
  )
}
