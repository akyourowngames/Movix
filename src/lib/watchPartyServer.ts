/** Server-only helpers for the watch party route handlers. */
import { NextResponse, type NextRequest } from 'next/server'
import { WATCH_PARTY_INVITE_PARAM } from '@/lib/watchParty'

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const jsonNoStore = (
  body: unknown,
  init?: { status?: number; headers?: Record<string, string> }
) =>
  NextResponse.json(body, {
    status: init?.status ?? 200,
    headers: { 'Cache-Control': 'no-store', ...init?.headers },
  })

/**
 * Reject cross-site state-changing requests. Same-origin browser POSTs send an
 * Origin header; non-browser callers without one still have to present a
 * Supabase session and pass the route/RPC rate limits.
 */
export const isSameOrigin = (request: NextRequest) => {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).origin === request.nextUrl.origin
  } catch {
    return false
  }
}

export const readJsonBody = async <T>(request: NextRequest): Promise<T | null> => {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

export const inviteTokenFromRequest = (request: NextRequest) =>
  request.nextUrl.searchParams.get(WATCH_PARTY_INVITE_PARAM) ??
  request.nextUrl.searchParams.get('token')

export const buildInvitePath = (roomId: string, token: string) =>
  `/watch-party/${roomId}?${WATCH_PARTY_INVITE_PARAM}=${encodeURIComponent(token)}`

/** Best-effort mapping of Postgres error messages to HTTP responses. */
export const rpcErrorResponse = (message: string) => {
  if (message.includes('room_rate_limited') || message.includes('rate_limited')) {
    return jsonNoStore({ error: 'rate_limited' }, { status: 429 })
  }
  if (message.includes('not_authenticated')) {
    return jsonNoStore({ error: 'auth_required' }, { status: 401 })
  }
  if (
    message.includes('invalid_') ||
    message.includes('violates') ||
    message.includes('check constraint')
  ) {
    return jsonNoStore({ error: 'invalid_request' }, { status: 400 })
  }
  console.error('watch-party rpc failed:', message)
  return jsonNoStore({ error: 'request_failed' }, { status: 500 })
}
