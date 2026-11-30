'use client'

import type { ReactNode } from 'react'
import { useFeedback } from '@/components/feedback/FeedbackProvider'

export default function FeedbackTrigger({
  className,
  children,
  onClick,
}: {
  className?: string
  children: ReactNode
  onClick?: () => void
}) {
  const { openFeedback } = useFeedback()

  return (
    <button
      type="button"
      onClick={() => {
        onClick?.()
        openFeedback()
      }}
      className={className}
    >
      {children}
    </button>
  )
}
