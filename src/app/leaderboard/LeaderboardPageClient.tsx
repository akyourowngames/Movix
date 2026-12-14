'use client'

import { useAuth } from '@/components/AuthProvider'
import { useLeaderboard } from '@/hooks/useLeaderboard'
import { LeaderboardPanel } from '@/components/gamification/LeaderboardPanel'

export default function LeaderboardPageClient() {
  const { user } = useAuth()
  const board = useLeaderboard(true, Boolean(user))

  return (
    <LeaderboardPanel
      scope={board.scope}
      onScopeChange={board.setScope}
      onDivisionChange={board.setDivision}
      payload={board.payload}
      level={board.level}
      loading={board.loading}
      error={board.error}
      signedIn={Boolean(user)}
      onRetry={board.reload}
    />
  )
}
