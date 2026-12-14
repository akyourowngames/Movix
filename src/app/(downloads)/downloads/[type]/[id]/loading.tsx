export default function DownloadsLoading() {
  return (
    <main className="min-h-screen bg-background pb-24 pt-24">
      <div className="page-shell max-w-5xl" aria-busy="true" aria-live="polite">
        <span className="sr-only">Loading downloads…</span>
        <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
        <div className="mt-6 flex flex-col gap-6 sm:flex-row">
          <div className="aspect-[2/3] w-32 shrink-0 animate-pulse rounded-xl border border-white/10 bg-white/5 sm:w-40" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="h-3 w-24 animate-pulse rounded bg-white/10" />
            <div className="h-9 w-2/3 animate-pulse rounded bg-white/10" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-white/10" />
            <div className="h-4 w-full max-w-xl animate-pulse rounded bg-white/10" />
            <div className="h-4 w-5/6 max-w-xl animate-pulse rounded bg-white/10" />
          </div>
        </div>
        <div className="mt-10 animate-pulse space-y-4">
          <div className="h-3 w-32 rounded bg-white/10" />
          <div className="h-8 w-64 rounded bg-white/10" />
          <div className="h-16 rounded-2xl border border-white/10 bg-white/[0.04]" />
          <div className="h-16 rounded-2xl border border-white/10 bg-white/[0.04]" />
          <div className="h-16 rounded-2xl border border-white/10 bg-white/[0.04]" />
        </div>
      </div>
    </main>
  )
}
