import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, ArrowLeft, ArrowRight, Download, HardDrive, Zap } from 'lucide-react'
import { getMovieDetails, getTVDetails } from '@/lib/tmdb'
import { getImageUrl } from '@/lib/catalog'
import { getTitleDownloads, groupDownloads, type DownloadMediaType } from '@/lib/downloads'
import { getDownloadMirrors } from '@/lib/directSources'
import { isSupabaseConfigured } from '@/lib/supabase/server'
import DownloadLinkButton from './DownloadLinkButton'
import ReportLinkButton from './ReportLinkButton'

export const dynamic = 'force-dynamic'

type RouteParams = { type: string; id: string }

const parseRoute = (params: RouteParams) => {
  if (params.type !== 'movie' && params.type !== 'tv') return null
  if (!/^\d{1,9}$/.test(params.id)) return null
  return { mediaType: params.type as DownloadMediaType, titleId: Number(params.id) }
}

interface TitleDetails {
  title?: string
  name?: string
  poster_path?: string | null
  release_date?: string
  first_air_date?: string
  overview?: string
  external_ids?: { imdb_id?: string | null }
}

const loadDetails = async (
  mediaType: DownloadMediaType,
  id: string
): Promise<TitleDetails | null> => {
  try {
    const details =
      mediaType === 'movie' ? await getMovieDetails(id) : await getTVDetails(id)
    if (!details || (details as { success?: boolean }).success === false) return null
    return details as TitleDetails
  } catch {
    return null
  }
}

const displayName = (details: TitleDetails | null, mediaType: DownloadMediaType, id: string) =>
  (mediaType === 'movie' ? details?.title : details?.name) ||
  `${mediaType === 'movie' ? 'Movie' : 'Series'} #${id}`

export async function generateMetadata({
  params,
}: {
  params: RouteParams
}): Promise<Metadata> {
  const parsed = parseRoute(params)
  if (!parsed) {
    return { title: 'Downloads not found', robots: { index: false, follow: false } }
  }

  const details = await loadDetails(parsed.mediaType, params.id)
  const name = displayName(details, parsed.mediaType, params.id)

  return {
    title: `Download ${name}`,
    description: `Verified download mirrors for ${name}. No account required.`,
    robots: { index: false, follow: false },
  }
}

const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Size unknown'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

const formatDate = (value: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const badgeClass =
  'inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground'

export default async function DownloadsPage({ params }: { params: RouteParams }) {
  const parsed = parseRoute(params)
  if (!parsed) notFound()

  const [details, links] = await Promise.all([
    loadDetails(parsed.mediaType, params.id),
    getTitleDownloads(parsed.mediaType, parsed.titleId),
  ])

  const name = displayName(details, parsed.mediaType, params.id)
  const year = String(details?.release_date || details?.first_air_date || '').slice(0, 4)
  const overview = typeof details?.overview === 'string' ? details.overview : ''
  const groups = groupDownloads(links)
  const linkCount = links.length
  const chain = await getDownloadMirrors(details?.title ?? details?.name, year, {
    series: parsed.mediaType === 'tv',
    imdbId: details?.external_ids?.imdb_id ?? null,
  })
  const mirrors = chain.mirrors
  const countParts = [
    year,
    parsed.mediaType === 'movie' ? 'Movie' : 'Series',
    linkCount > 0 ? `${linkCount} verified ${linkCount === 1 ? 'link' : 'links'}` : '',
    chain.total > 0 ? `${chain.total} direct ${chain.total === 1 ? 'mirror' : 'mirrors'}` : '',
    'No account required',
  ].filter(Boolean)

  return (
    <main className="min-h-screen bg-background pb-24 pt-24">
      <div className="page-shell max-w-5xl">
        <Link
          href={`/${parsed.mediaType}/${params.id}`}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {parsed.mediaType === 'movie' ? 'movie' : 'series'}
        </Link>

        <header className="mt-6 flex flex-col gap-6 sm:flex-row">
          <div className="relative aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/5 sm:w-40">
            {details?.poster_path ? (
              <Image
                src={getImageUrl(details.poster_path, 'w342')}
                alt={`${name} poster`}
                fill
                sizes="(max-width: 640px) 128px, 160px"
                className="object-cover"
                priority
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <HardDrive className="h-8 w-8" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Downloads
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-foreground sm:text-4xl">
              {name}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {countParts.join(' · ')}
            </p>
            {overview && (
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {overview.length > 220 ? `${overview.slice(0, 217).replace(/\s+\S*$/, '')}…` : overview}
              </p>
            )}
            <p className="mt-4 max-w-2xl text-xs leading-relaxed text-muted-foreground">
              Files are hosted by third-party mirrors. We never proxy download traffic through our
              servers — the button opens the host directly.
            </p>
          </div>
        </header>

        {!isSupabaseConfigured && (
          <div className="mt-8 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm text-amber-100/90">
            Download storage is not configured on this deployment.
          </div>
        )}

        {mirrors.length > 0 && (
          <section aria-labelledby="direct-mirrors-heading" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  Direct mirrors
                </p>
                <h2 id="direct-mirrors-heading" className="mt-2 font-display text-2xl text-foreground">
                  Instant download
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Served straight from the 10Gbps file server — one hop, no account.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
                {chain.provider ?? 'Direct'} · fastest
              </span>
            </div>

            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mirrors.map((mirror, index) => (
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
                      <span className="flex flex-wrap justify-end gap-1.5">
                        <span className={badgeClass}>{mirror.provider}</span>
                        <span className={badgeClass}>{mirror.sizeText}</span>
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{mirror.meta ?? 'Direct mirror'}</p>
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
            <p className="mt-3 text-xs text-muted-foreground">
              {chain.truncated
                ? `Showing the ${mirrors.length} best of ${chain.total} mirrors — open the title page for the rest. `
                : ''}
              The mirror opens the host&apos;s landing page; the file then downloads from their fast
              gateway. Speeds vary with your connection.
            </p>
          </section>
        )}

        {groups.length === 0 && mirrors.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
            <HardDrive className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 font-display text-2xl text-foreground">No verified downloads yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Links are checked every few hours and removed when a host drops them. Check back
              soon, or use a streaming server in the meantime.
            </p>
            <Link
              href={`/${parsed.mediaType}/${params.id}`}
              className="mt-6 inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-white/5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to the title page
            </Link>
          </div>
        ) : (
          <div className="mt-10 space-y-6">
            {groups.map((group) => {
              const groupCount = group.codecs.reduce((total, entry) => total + entry.links.length, 0)
              const headingId = `resolution-${group.resolution.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`

              return (
                <section
                  key={group.resolution}
                  aria-labelledby={headingId}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-card/60"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                    <h2 id={headingId} className="font-display text-xl text-foreground">
                      {group.resolution}
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      {groupCount} {groupCount === 1 ? 'link' : 'links'}
                    </span>
                  </div>

                  <div className="divide-y divide-white/5">
                    {group.codecs.map((codecGroup) => (
                      <div key={codecGroup.codec} className="px-5 py-4">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                          {codecGroup.codec}
                        </h3>

                        <ul className="mt-3 space-y-3">
                          {codecGroup.links.map((link) => (
                            <li
                              key={link.id}
                              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4"
                            >
                              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-foreground">{link.hostName}</span>
                                    <span className={badgeClass}>{link.audioTrack}</span>
                                    <span className={badgeClass}>{formatBytes(link.fileSizeBytes)}</span>
                                    {link.durabilityRank <= 2 && (
                                      <span className="inline-flex items-center rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-emerald-300">
                                        Durable host
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                                    {link.checksum && (
                                      <p className="break-all">
                                        <span className="text-muted-foreground/80">Checksum </span>
                                        <code className="font-mono text-foreground/80">{link.checksum}</code>
                                      </p>
                                    )}
                                    <p>
                                      {link.verifiedAt
                                        ? `Verified ${formatDate(link.verifiedAt)}`
                                        : 'Awaiting verification'}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-start gap-2 sm:justify-end">
                                  <DownloadLinkButton urlB64={link.urlB64} />
                                  <ReportLinkButton downloadId={link.id} />
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}

        <aside className="mt-10 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm text-amber-100/90">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Mirror links expire fast. If a download fails, hit <strong>Report dead link</strong>{' '}
              and try another host. Links are re-checked automatically every few hours.
            </p>
          </div>
        </aside>
      </div>
    </main>
  )
}
