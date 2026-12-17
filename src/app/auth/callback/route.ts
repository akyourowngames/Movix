import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { friendlyOAuthError } from '@/lib/oauthErrors'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const requestedNext = searchParams.get('next') ?? '/'
  const nextUrl = new URL(requestedNext, origin)
  const next =
    requestedNext.startsWith('/') &&
    !requestedNext.startsWith('//') &&
    !requestedNext.includes('\\') &&
    nextUrl.origin === origin
      ? `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`
      : '/'

  if (code) {
    const supabase = createServerSupabaseClient()
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  const loginUrl = new URL('/login', origin)
  loginUrl.searchParams.set(
    'error',
    friendlyOAuthError(searchParams.get('error'), searchParams.get('error_code'))
  )
  if (next !== '/') loginUrl.searchParams.set('next', next)
  return NextResponse.redirect(loginUrl)
}
