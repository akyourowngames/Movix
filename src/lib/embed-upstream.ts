import { getHostConfig, parseEmbedTarget } from './embed-hosts'

export interface UpstreamResult {
  response: Response
  url: URL
  host: string
}

export type UpstreamFailure = { error: 'upstream' | 'timeout' | 'blocked' }

interface UpstreamOptions {
  userAgent: string
  spoofReferer: boolean
  range?: string | null
  alwaysReferer?: boolean
}

const MAX_REDIRECTS = 3
const TIMEOUT_MS = 10_000
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

export async function fetchEmbedUpstream(target: URL, options: UpstreamOptions): Promise<UpstreamResult | UpstreamFailure> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let current = target

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const config = getHostConfig(current.hostname)
      const headers = new Headers()
      if (options.userAgent) headers.set('user-agent', options.userAgent)
      headers.set('accept', '*/*')
      headers.set('accept-encoding', 'identity')
      if (options.range) headers.set('range', options.range)
      if (options.spoofReferer || options.alwaysReferer) {
        const origin = `${current.protocol}//${current.host}`
        headers.set('referer', `${origin}/`)
        if (options.spoofReferer) headers.set('origin', origin)
      }
      void config

      const response = await fetch(current.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal,
      })

      if (REDIRECT_STATUSES.has(response.status)) {
        const location = response.headers.get('location')
        if (!location) return { error: 'upstream' }
        await response.body?.cancel().catch(() => undefined)
        if (hop === MAX_REDIRECTS) return { error: 'upstream' }
        const next = parseEmbedTarget(new URL(location, current).toString())
        if (!next) return { error: 'blocked' }
        current = next
        continue
      }

      return { response, url: current, host: current.hostname }
    }
    return { error: 'upstream' }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    return { error: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'upstream' }
  }
}
