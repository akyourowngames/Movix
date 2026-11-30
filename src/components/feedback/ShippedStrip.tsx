import Link from 'next/link'
import { ArrowRight, Sparkles, ThumbsUp } from 'lucide-react'
import { fetchRoadmap } from '@/lib/roadmapServer'
import { roadmapTitle, type RoadmapItem } from '@/lib/roadmap'

const statusLabel = (item: RoadmapItem) =>
  item.status === 'in_progress' ? 'In progress' : item.status === 'planned' ? 'Planned' : 'Shipped'

export default async function ShippedStrip() {
  const roadmap = await fetchRoadmap({ limit: 8 })
  if (!roadmap || roadmap.items.length === 0) return null

  const shipped = roadmap.items.filter((item) => item.status === 'shipped').slice(0, 6)
  const planned = roadmap.items
    .filter((item) => item.status !== 'shipped')
    .sort((a, b) => b.vote_count - a.vote_count)
    .slice(0, 4)
  const items = shipped.length > 0 ? shipped : planned
  if (items.length === 0) return null

  const live = shipped.length > 0

  return (
    <section aria-labelledby="shipped-strip-heading" className="page-shell mt-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-1.5 text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="lang-en">From your feedback</span>
            <span className="lang-hi">आपके फीडबैक से</span>
          </p>
          <h2 id="shipped-strip-heading" className="mt-1 font-display text-xl font-semibold text-white sm:text-2xl">
            <span className="lang-en">{live ? 'You asked, we built' : 'Coming next'}</span>
            <span className="lang-hi">{live ? 'आपने कहा, हमने बनाया' : 'अगला अपडेट'}</span>
          </h2>
        </div>
        <Link
          href="/roadmap"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-amber-300"
        >
          <span className="lang-en">Vote on the roadmap</span>
          <span className="lang-hi">रोडमैप पर वोट करें</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {items.map((item) => (
          <li key={item.id} className="shrink-0 snap-start">
            <Link
              href={`/roadmap#request-${item.id}`}
              className="flex h-full w-[240px] flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-primary/40 hover:bg-white/[0.05] sm:w-[280px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    item.status === 'shipped'
                      ? 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200'
                      : item.status === 'in_progress'
                        ? 'border-blue-400/30 bg-blue-950/30 text-blue-200'
                        : 'border-primary/40 bg-primary/10 text-primary'
                  }`}
                >
                  {statusLabel(item)}
                </span>
                {item.status !== 'shipped' ? (
                  <span className="flex items-center gap-1 text-xs tabular-nums text-white/50">
                    <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                    {item.vote_count}
                  </span>
                ) : null}
              </div>

              <p className="mt-3 line-clamp-2 text-sm font-semibold leading-6 text-white">
                {roadmapTitle(item, 'en')}
              </p>
              {item.public_note ? (
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                  {item.public_note}
                </p>
              ) : null}

              <span className="mt-auto pt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                <span className="lang-en">{live ? 'See what shipped' : 'Vote for it'}</span>
                <span className="lang-hi">{live ? 'देखें क्या आया' : 'इसे वोट दें'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
