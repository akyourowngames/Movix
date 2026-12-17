'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/AuthProvider'
import { friendlyOAuthError } from '@/lib/oauthErrors'

const AUTH_PARAM_KEYS = ['error', 'error_code', 'error_description', 'sb'] as const
const SKIP_PATHS = new Set(['/login', '/signup'])

const stripAuthParams = (raw: string, prefix: '?' | '#') => {
  const params = new URLSearchParams(raw)
  AUTH_PARAM_KEYS.forEach((key) => params.delete(key))
  const rest = params.toString()
  return rest ? `${prefix}${rest}` : ''
}

/**
 * Supabase Auth redirects failed OAuth callbacks to the site URL with raw
 * error params (`?error=...&error_code=bad_oauth_state...`). Most are replayed
 * callbacks from users who already signed in, so clean the URL for them and
 * send everyone else to /login with a readable message.
 */
export default function OAuthErrorRedirect() {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current || loading || SKIP_PATHS.has(pathname)) return

    const { search, hash, pathname: path } = window.location
    const query = new URLSearchParams(search)
    const fragment = new URLSearchParams(hash.replace(/^#/, ''))
    const error = query.get('error') || fragment.get('error')
    const errorCode = query.get('error_code') || fragment.get('error_code')
    if (!errorCode && !error) return

    handled.current = true

    if (user) {
      const cleaned = `${path}${stripAuthParams(search, '?')}${
        hash ? stripAuthParams(hash.replace(/^#/, ''), '#') : ''
      }`
      window.history.replaceState(null, '', cleaned || path)
      return
    }

    router.replace(`/login?error=${encodeURIComponent(friendlyOAuthError(error, errorCode))}`)
  }, [user, loading, pathname, router])

  return null
}
