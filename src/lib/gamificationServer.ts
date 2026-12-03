import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getSeasonEpisodes, getTitleBasics } from '@/lib/tmdb'
import {
  GAMIFICATION_ERRORS,
  istDayKey,
  sanitizeRuntimeSeconds,
  type MediaKind,
} from '@/lib/gamification'

export interface ResolvedRuntime {
  seconds: number
  source: 'tmdb' | 'fallback'
}

const FALLBACK_MOVIE_SECONDS = 5400
const FALLBACK_EPISODE_SECONDS = 1800

const readEpisodeRuntime = (basics: unknown): number | null => {
  if (!basics || typeof basics !== 'object') return null
  const data = basics as Record<string, unknown>
  const runtimes = data.episode_run_time
  if (Array.isArray(runtimes) && typeof runtimes[0] === 'number') return runtimes[0]
  const lastEpisode = data.last_episode_to_air
  if (lastEpisode && typeof lastEpisode === 'object') {
    const runtime = (lastEpisode as Record<string, unknown>).runtime
    if (typeof runtime === 'number') return runtime
  }
  return null
}

/**
 * Runtime is resolved server-side from TMDB so the client cannot inflate the
 * cap. Any failure falls back to a fixed length, recorded for audit.
 */
export const resolveRuntimeSeconds = async (
  mediaType: MediaKind,
  tmdbId: number,
  season: number | null,
  episode: number | null
): Promise<ResolvedRuntime> => {
  try {
    if (mediaType === 'tv') {
      let runtime: number | null = null

      if (season && episode) {
        const data = await getSeasonEpisodes(String(tmdbId), season)
        const episodes = (data as { episodes?: Array<Record<string, unknown>> }).episodes
        const match = Array.isArray(episodes)
          ? episodes.find((item) => item?.episode_number === episode)
          : undefined
        if (match && typeof match.runtime === 'number') runtime = match.runtime
      }

      if (runtime === null) {
        runtime = readEpisodeRuntime(await getTitleBasics('tv', String(tmdbId)))
      }

      return {
        seconds: sanitizeRuntimeSeconds(runtime, FALLBACK_EPISODE_SECONDS),
        source: runtime === null ? 'fallback' : 'tmdb',
      }
    }

    const basics = await getTitleBasics('movie', String(tmdbId))
    const runtime =
      basics && typeof (basics as Record<string, unknown>).runtime === 'number'
        ? ((basics as Record<string, unknown>).runtime as number)
        : null

    return {
      seconds: sanitizeRuntimeSeconds(runtime, FALLBACK_MOVIE_SECONDS),
      source: runtime === null ? 'fallback' : 'tmdb',
    }
  } catch {
    return {
      seconds: mediaType === 'tv' ? FALLBACK_EPISODE_SECONDS : FALLBACK_MOVIE_SECONDS,
      source: 'fallback',
    }
  }
}

export const gamificationErrorResponse = (message: string): NextResponse => {
  const normalized = (message || '').trim()
  const direct = GAMIFICATION_ERRORS[normalized]
  if (direct) {
    return NextResponse.json(
      { error: direct.error },
      { status: direct.status, headers: { 'Cache-Control': 'no-store' } }
    )
  }
  if (normalized.startsWith('invalid_')) {
    return NextResponse.json(
      { error: 'invalid_request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }
  if (/rate_limited/.test(normalized)) {
    return NextResponse.json(
      { error: 'rate_limited' },
      { status: 429, headers: { 'Cache-Control': 'no-store' } }
    )
  }
  console.error('gamification_rpc_failed', normalized)
  return NextResponse.json(
    { error: 'request_failed' },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  )
}

/** Non-reversible audit fingerprint: ip + user + IST day. */
export const ipHash = (request: Request, userId: string): string => {
  const forwarded = request.headers.get('x-forwarded-for') || ''
  const ip =
    request.headers.get('x-vercel-forwarded-for') ||
    request.headers.get('x-real-ip') ||
    forwarded.split(',')[0]?.trim() ||
    'unknown'
  return createHash('sha256')
    .update(`${ip}|${userId}|${istDayKey(new Date())}`)
    .digest('hex')
}
