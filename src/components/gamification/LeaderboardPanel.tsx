'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Clock3, Flame, RefreshCw, Trophy } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import {
  istWeekStartUtc,
  levelRingClass,
  levelTier,
  levelTitle,
  type LeaderboardPayload,
  type LeaderboardScope,
} from '@/lib/gamification'

// Cohorts are capped at 10 users, so zones are division-relative.
const DIVISION_SIZE = 10
const PROMOTION_CUTOFF = 3
const SAFETY_CUTOFF = 7

export interface LeaderboardPanelProps {
  scope: LeaderboardScope
  onScopeChange: (scope: LeaderboardScope) => void
  onDivisionChange: (division: number) => void
  payload: LeaderboardPayload | null
  level: number | null
  loading: boolean
  error: boolean
  signedIn: boolean
  onRetry?: () => void
}

const resetCountdown = () => {
  const now = Date.now()
  const next = istWeekStartUtc(new Date()).getTime() + 7 * 86_400_000
  const remaining = Math.max(0, next - now)
  return {
    days: Math.floor(remaining / 86_400_000),
    hours: Math.floor((remaining % 86_400_000) / 3_600_000),
  }
}

const zoneLabel = (rank: number) =>
  rank <= PROMOTION_CUTOFF
    ? { en: 'Promotion zone', hi: 'प्रमोशन ज़ोन' }
    : rank <= SAFETY_CUTOFF
      ? { en: 'Safety zone', hi: 'सेफ्टी ज़ोन' }
      : { en: 'Demotion zone', hi: 'डिमोशन ज़ोन' }

export const LeaderboardPanel = ({
  scope,
  onScopeChange,
  onDivisionChange,
  payload,
  level,
  loading,
  error,
  signedIn,
  onRetry,
}: LeaderboardPanelProps) => {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)
  const reduce = useReducedMotion()

  const rows = payload?.rows ?? []
  const me = payload?.me ?? null
  const countdown = resetCountdown()
  const tier = level ? levelTier(level) : null
  const title = level ? levelTitle(level) : null
  const marker =
    me !== null
      ? Math.min(100, Math.max(0, ((me.rank - 0.5) / DIVISION_SIZE) * 100))
      : null
  const meOutside = Boolean(me && rows.length > 0 && !rows.some((row) => row.rank === me.rank))

  return (
    <div className="space-y-4">
      {/* Level hero */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-primary/12 via-transparent to-transparent p-5 text-center">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary ${
            tier ? levelRingClass(tier) : ''
          }`}
        >
          <Trophy aria-hidden="true" className="h-7 w-7" />
        </div>
        <p className="mt-3 font-display text-lg font-semibold">
          {level ? l(`Level ${level}`, `लेवल ${level}`) : l('CineRank', 'सिनेरैंक')}
        </p>
        <p className="text-xs text-muted-foreground">
          {title ? (language === 'hi' ? title.hi : title.en) : l('Earn XP by watching', 'देखकर XP कमाएं')}
        </p>
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-[11px] tabular-nums text-muted-foreground">
          <Clock3 aria-hidden="true" className="h-3 w-3" />
          {l('Leaderboard updates in', 'लीडरबोर्ड अपडेट होगा')} {countdown.days}d {countdown.hours}h
        </p>
      </div>

      {/* Scope toggle */}
      <div className="flex justify-center">
        <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-1 text-xs font-semibold">
          {(
            [
              { id: 'weekly' as const, en: 'This week', hi: 'इस हफ्ते' },
              { id: 'all' as const, en: 'All time', hi: 'अब तक' },
            ]
          ).map((tab) => {
            const active = scope === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onScopeChange(tab.id)}
                aria-pressed={active}
                className={`min-h-9 rounded-full px-4 transition-colors ${
                  active ? 'bg-primary text-black' : 'text-white/70 hover:text-white'
                }`}
              >
                {l(tab.en, tab.hi)}
              </button>
            )
          })}
        </div>
      </div>

      {/* Division switcher */}
      {payload && payload.division_count > 0 && (
        <div className="flex items-center justify-center gap-2 text-xs font-semibold">
          <button
            type="button"
            aria-label={l('Previous division', 'पिछला डिवीजन')}
            disabled={payload.division <= 1}
            onClick={() => onDivisionChange(payload.division - 1)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/70 transition-colors hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 tabular-nums">
            {l(
              `Division ${payload.division} of ${payload.division_count}`,
              `डिवीजन ${payload.division} / ${payload.division_count}`
            )}
            {signedIn && payload.your_division === payload.division && (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-primary">
                {l('You', 'आप')}
              </span>
            )}
          </span>
          <button
            type="button"
            aria-label={l('Next division', 'अगला डिवीजन')}
            disabled={payload.division >= payload.division_count}
            onClick={() => onDivisionChange(payload.division + 1)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/70 transition-colors hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Zones */}
      <div>
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
          <span>{l('Promotion 1–3', 'प्रमोशन 1–3')}</span>
          <span>{l('Safety 4–7', 'सेफ्टी 4–7')}</span>
          <span>{l('Demotion 8–10', 'डिमोशन 8–10')}</span>
        </div>
        <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-full">
          <div className="absolute inset-y-0 left-0 w-[30%] bg-primary/70" />
          <div className="absolute inset-y-0 left-[30%] w-[40%] bg-emerald-500/45" />
          <div className="absolute inset-y-0 left-[70%] right-0 bg-accent/45" />
          {marker !== null && (
            <div
              aria-hidden="true"
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-lg"
              style={{ left: `${marker}%` }}
            />
          )}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          {me
            ? l(
                `You are #${me.rank} — ${zoneLabel(me.rank).en}`,
                `आप #${me.rank} पर हैं — ${zoneLabel(me.rank).hi}`
              )
            : signedIn
              ? l(
                  'XP starts at 2 min of verified playback or 10 min of embedded playback.',
                  'XP 2 मिनट वेरिफाइड या 10 मिनट एम्बेडेड प्लेबैक से शुरू होता है।'
                )
              : l('Sign in to join the board.', 'बोर्ड में शामिल होने के लिए साइन इन करें।')}
        </p>
      </div>

      {/* Rows */}
      {error ? (
        <div className="rounded-xl border border-white/10 bg-black/20 p-5 text-center text-sm text-muted-foreground">
          <p>{l('The leaderboard could not load.', 'लीडरबोर्ड लोड नहीं हो सका।')}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-xs font-medium text-white/85 hover:bg-white/10"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              {l('Retry', 'फिर कोशिश करें')}
            </button>
          )}
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="space-y-2" role="status" aria-label={l('Loading leaderboard', 'लीडरबोर्ड लोड हो रहा है')}>
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-14 rounded-xl skeleton-surface" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-black/20 p-5 text-center text-sm text-muted-foreground">
          {l(
            'No XP here yet. Try All time, or watch something to claim the top spot.',
            'यहाँ अभी XP नहीं है। अब तक देखें, या टॉप पर आने के लिए कुछ देखें।'
          )}
        </div>
      ) : (
        <ol className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-black/20">
          {rows.map((row, index) => {
            const isMe = me?.rank === row.rank
            const initial = (row.display_name[0] ?? '?').toUpperCase()
            return (
              <motion.li
                key={row.user_id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index, 10) * 0.03, duration: 0.25 }}
                className={`flex items-center gap-3 px-3 py-2.5 sm:px-4 ${
                  isMe ? 'bg-primary/10' : ''
                }`}
              >
                <span
                  className={`w-9 shrink-0 text-center font-display text-xl font-black tabular-nums ${
                    row.rank <= 3 ? 'text-primary' : 'text-white/40'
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
                      {row.current_streak}-day
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {row.xp.toLocaleString('en-IN')} <span className="text-[10px] text-muted-foreground">XP</span>
                </span>
              </motion.li>
            )
          })}
        </ol>
      )}

      {meOutside && me && (
        <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/[0.07] px-3 py-2.5 sm:px-4">
          <span className="w-9 shrink-0 text-center font-display text-xl font-black tabular-nums text-primary">
            {me.rank}
          </span>
          <p className="flex-1 text-sm font-semibold">{l('You', 'आप')}</p>
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {me.xp.toLocaleString('en-IN')} XP
          </span>
        </div>
      )}

      {!signedIn && (
        <p className="text-center text-[11px] text-muted-foreground">
          {l('Sign in to earn XP and join the board.', 'XP कमाने और बोर्ड में आने के लिए साइन इन करें।')}
        </p>
      )}
    </div>
  )
}

export default LeaderboardPanel
