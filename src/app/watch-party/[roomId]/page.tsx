import type { Metadata } from 'next'
import WatchPartyRoom from '@/components/WatchPartyRoom'

export const metadata: Metadata = {
  title: 'Watch Party',
  description: 'Watch together with party chat, reactions, and spoiler-safe scene notes.',
  robots: { index: false, follow: false },
}

type SearchValue = string | string[] | undefined
const single = (value: SearchValue) => typeof value === 'string' ? value : undefined
const positiveInteger = (value: SearchValue) => {
  const parsed = Number(single(value))
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

export default function WatchPartyPage({
  params,
  searchParams,
}: {
  params: { roomId: string }
  searchParams?: {
    t?: SearchValue
    token?: SearchValue
    movieId?: SearchValue
    title?: SearchValue
    backdrop?: SearchValue
    mediaType?: SearchValue
    season?: SearchValue
    episode?: SearchValue
  }
}) {
  // The invite token is the only trusted way in. Legacy media params are kept
  // as display fallbacks until the room resolves its own stored context.
  const inviteToken = single(searchParams?.t) || single(searchParams?.token) || null
  const movieId = single(searchParams?.movieId)
  const title = single(searchParams?.title) || 'Watch party'
  const backdropPath = single(searchParams?.backdrop)
  const mediaType = single(searchParams?.mediaType) === 'tv' ? 'tv' : 'movie'

  return (
    <WatchPartyRoom
      roomId={params.roomId}
      inviteToken={inviteToken}
      movieId={movieId}
      title={title}
      backdropPath={backdropPath}
      mediaType={mediaType}
      season={positiveInteger(searchParams?.season)}
      episode={positiveInteger(searchParams?.episode)}
    />
  )
}
