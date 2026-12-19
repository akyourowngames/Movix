'use client'

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Loader2, Radio } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'

interface WatchPartyLauncherProps {
  movieId: string
  title: string
  backdropPath?: string | null
  mediaType?: 'movie' | 'tv'
  season?: number
  episode?: number
  fullWidth?: boolean
}

interface CreateRoomResponse {
  ok?: boolean
  invitePath?: string
  error?: string
}

export default function WatchPartyLauncher({ movieId, title, backdropPath, mediaType = 'movie', season, episode, fullWidth = false }: WatchPartyLauncherProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { user, configured } = useAuth()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const startParty = async () => {
    if (loading) return
    setError(null)

    if (!configured) {
      setError('Watch parties need accounts, which are not configured on this deployment.')
      return
    }
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`)
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/watch-party/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ tmdbId: movieId, mediaType, title, backdropPath, season, episode }),
      })
      const data = await response.json().catch(() => null) as CreateRoomResponse | null

      if (!response.ok || !data?.invitePath) {
        if (data?.error === 'rate_limited') setError('You have created a lot of rooms recently. Try again later.')
        else if (data?.error === 'auth_required') setError('Sign in to start a watch party.')
        else setError('Could not start the party. Try again.')
        return
      }

      router.push(data.invitePath)
    } catch {
      setError('Could not start the party. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={`flex flex-col items-start gap-1 ${fullWidth ? 'w-full sm:w-auto' : ''}`}>
      <button
        type="button"
        onClick={startParty}
        disabled={loading}
        aria-busy={loading}
        className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 text-sm font-semibold text-white transition-colors hover:border-primary/50 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? 'w-full justify-center sm:w-auto' : ''}`}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <Radio className="h-4 w-4 text-primary" aria-hidden="true" />
        )}
        <span>{loading ? 'Starting party…' : 'Watch together'}</span>
      </button>
      {error && <p role="alert" className="max-w-xs text-xs text-rose-300/90">{error}</p>}
    </div>
  )
}
