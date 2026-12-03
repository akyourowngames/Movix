import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Flame } from 'lucide-react'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import {
  isValidScope,
  type LeaderboardPayload,
  type LeaderboardScope,
} from '@/lib/gamification'
import { LeaderboardTabs } from './LeaderboardTabs'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Leaderboard',
  description: 'See who is earning the most XP on CineHindi this week.',
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: { scope?: string }
}) {
  const scope: LeaderboardScope = isValidScope(searchParams.scope) ? searchParams.scope : 'weekly'
  const supabase = createServerSupabaseClient()

  let payload: LeaderboardPayload | null = null
  let failed = false

  if (supabase) {
    const { data, error } = await supabase.rpc('gamification_leaderboard', {
      p_scope: scope,
      p_limit: 50,
    })
    if (error) failed = true
    else payload = data as unknown as LeaderboardPayload
  } else {
    failed = true
  }

  const rows = payload?.rows ?? []
  const me = payload?.me ?? null
  const meOutside = Boolean(me && rows.length > 0 && !rows.some((row) => row.rank === me.rank))

  return (
    <main className="min-h-screen bg-background pb-32 pt-24">
      <div className="page-shell max-w-4xl">
        <Link
          href="/profile"
          className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Back to profile
        </Link>

        <header className="mb-8">
          <p className="eyebrow text-primary">CineHindi</p>
          <h1 className="font-display text-3xl font-bold md:text-5xl">Leaderboard</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            XP comes from verified watch time — 1 XP for every 2 minutes.
          </p>
        </header>

        <LeaderboardTabs scope={scope} />

        {failed ? (
          <div
            role="status"
            className="rounded-2xl border border-white/10 bg-card p-6 text-sm text-muted-foreground"
          >
            The leaderboard could not load right now. Please try again in a moment.
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-card p-6 text-sm text-muted-foreground">
            No one has earned XP yet{scope === 'weekly' ? ' this week' : ''}. Watch something to
            claim the top spot.
          </div>
        ) : (
          <>
            <ol className="overflow-hidden rounded-2xl border border-white/10 bg-card">
              {rows.map((row) => {
                const initial = (row.display_name[0] ?? '?').toUpperCase()
                const isMe = me?.rank === row.rank
                const top = row.rank <= 3
                return (
                  <li
                    key={row.user_id}
                    className={`flex items-center gap-3 px-4 py-3 sm:px-5 ${
                      isMe ? 'bg-primary/10 ring-1 ring-inset ring-primary/30' : ''
                    }`}
                  >
                    <span
                      className={`w-10 shrink-0 text-center font-display text-2xl font-black tabular-nums md:text-4xl ${
                        top ? 'text-primary' : 'text-white/40'
                      }`}
                      aria-label={`Rank ${row.rank}`}
                    >
                      {row.rank}
                    </span>
                    {row.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={row.avatar_url}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-full border border-white/10 object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {initial}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{row.display_name}</p>
                      {row.current_streak > 0 && (
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Flame aria-hidden="true" className="h-3 w-3 text-primary" />
                          {row.current_streak}-day streak
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {row.xp.toLocaleString('en-IN')} XP
                    </span>
                  </li>
                )
              })}
            </ol>

            {meOutside && me && (
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/[0.07] px-4 py-3 sm:px-5">
                <span className="w-10 shrink-0 text-center font-display text-2xl font-black tabular-nums text-primary">
                  {me.rank}
                </span>
                <p className="flex-1 text-sm font-semibold">You</p>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {me.xp.toLocaleString('en-IN')} XP
                </span>
              </div>
            )}

            {payload && !payload.viewer_signed_in && (
              <p className="mt-4 text-xs text-muted-foreground">
                Sign in to appear on the leaderboard.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  )
}
