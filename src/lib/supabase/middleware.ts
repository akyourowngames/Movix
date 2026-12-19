import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from './types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** Download, history and account routes require a session; everything else is public browsing. */
const PROTECTED_PREFIXES = ['/profile', '/account', '/admin', '/watch-party', '/downloads', '/history']

const AUTH_PATHS = new Set(['/login', '/signup'])

const isProtectedPath = (pathname: string) =>
  PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

const safeNext = (value: string | null) =>
  value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value
    : '/'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  let pendingCookies: { name: string; value: string; options: CookieOptions }[] = []

  if (!supabaseUrl || !supabaseKey) return response

  const supabase = createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        pendingCookies = cookiesToSet
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname, search } = request.nextUrl
  const isApi = pathname.startsWith('/api')

  const redirectWithCookies = (target: URL) => {
    const redirect = NextResponse.redirect(target)
    pendingCookies.forEach(({ name, value, options }) =>
      redirect.cookies.set(name, value, options)
    )
    return redirect
  }

  if (!user && !isApi && isProtectedPath(pathname)) {
    const target = request.nextUrl.clone()
    target.pathname = '/login'
    target.search = ''
    if (pathname !== '/') target.searchParams.set('next', `${pathname}${search}`)
    return redirectWithCookies(target)
  }

  if (user && AUTH_PATHS.has(pathname)) {
    const target = request.nextUrl.clone()
    const next = safeNext(request.nextUrl.searchParams.get('next'))
    const [nextPathname, nextSearch = ''] = next.split('?')
    target.pathname = nextPathname
    target.search = nextSearch ? `?${nextSearch}` : ''
    return redirectWithCookies(target)
  }

  return response
}
