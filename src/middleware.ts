import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { resolveDomainRoute } from '@/lib/domainRouter'

export async function middleware(request: NextRequest) {
  // Images use a custom external loader; the built-in optimizer is not needed.
  if (request.nextUrl.pathname === '/_next/image') {
    return new NextResponse(null, { status: 404 })
  }

  try {
    const hostHeader = request.headers.get('host')
    let hostname = request.nextUrl.hostname
    if (hostHeader) {
      try {
        hostname = new URL(`http://${hostHeader}`).hostname
      } catch {
        // Keep nextUrl hostname when the Host header is malformed.
      }
    }

    const route = await resolveDomainRoute(hostname)
    if (route?.action === 'redirect' && route.redirectDomain) {
      const target = request.nextUrl.clone()
      target.protocol = 'https:'
      target.host = route.redirectDomain
      target.port = ''
      return NextResponse.redirect(target, 307)
    }
  } catch {
    // Domain routing must never block a request.
  }

  return updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|sw\\.js|favicon.ico|screenshots/|downloads(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest|html)$).*)',
  ],
}
