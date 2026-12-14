'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, Download } from 'lucide-react'
import type { ProviderPanel } from '@/lib/directSources'

const badgeClass =
  'inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground'

const STORAGE_KEY = 'movix:download-providers:open'

export default function DownloadProviders({ panels }: { panels: ProviderPanel[] }) {
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(panels.length > 0 ? [panels[0].id] : [])
  )

  // Persisted expand state (localStorage is client-only, so restore after mount).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return
      const valid = parsed.filter(
        (id): id is string => typeof id === 'string' && panels.some((panel) => panel.id === id)
      )
      setOpenIds(new Set(valid))
    } catch {
      // Storage can be blocked; first-panel default is fine.
    }
  }, [panels])

  const toggle = (id: string) => {
    setOpenIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)))
      } catch {
        // Persisting is best-effort.
      }
      return next
    })
  }

  return (
    <div className="mt-5 space-y-4">
      {panels.map((panel) => {
        const open = openIds.has(panel.id)
        const bodyId = `provider-${panel.id}-body`
        return (
          <section
            key={panel.id}
            className="overflow-hidden rounded-2xl border border-white/10 bg-card/60"
          >
            <button
              type="button"
              onClick={() => toggle(panel.id)}
              aria-expanded={open}
              aria-controls={bodyId}
              className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-4 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="font-display text-lg font-semibold text-foreground">
                {panel.name}
              </span>
              <span className={badgeClass}>
                {panel.total} {panel.total === 1 ? 'mirror' : 'mirrors'}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:inline">{panel.note}</span>
              <ChevronDown
                aria-hidden="true"
                className={`ml-auto h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 ${
                  open ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div
              id={bodyId}
              className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
              }`}
            >
              <div className="overflow-hidden">
                <ul key={open ? 'open' : 'closed'} className="grid gap-4 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
                  {panel.mirrors.map((mirror, index) => (
                    <li
                      key={mirror.url}
                      className="download-mirror-card"
                      style={{ animationDelay: `${Math.min(index * 70, 420)}ms` }}
                    >
                      <a
                        href={mirror.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-card/60 p-5 transition-[transform,border-color,background-color] duration-300 ease-out hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/80"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                        />
                        <div className="flex items-start justify-between gap-3">
                          <span className="font-display text-3xl font-semibold leading-none text-foreground">
                            {mirror.quality}
                          </span>
                          <span className={badgeClass}>{mirror.sizeText}</span>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {mirror.meta ?? 'Direct mirror'}
                        </p>
                        <span className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-foreground transition-colors duration-300 group-hover:border-primary/50 group-hover:bg-primary group-hover:text-primary-foreground">
                          <Download className="h-4 w-4" aria-hidden="true" />
                          Download
                          <ArrowRight
                            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
                {panel.total > panel.mirrors.length && (
                  <p className="px-5 pb-5 text-xs text-muted-foreground">
                    Showing the {panel.mirrors.length} best of {panel.total} — open the host page
                    for the rest.
                  </p>
                )}
              </div>
            </div>
          </section>
        )
      })}
    </div>
  )
}
