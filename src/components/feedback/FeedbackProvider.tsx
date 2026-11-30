'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import FeedbackDialog from '@/components/feedback/FeedbackDialog'

interface FeedbackContextValue {
  isOpen: boolean
  openFeedback: () => void
  closeFeedback: () => void
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const openFeedback = useCallback(() => setIsOpen(true), [])
  const closeFeedback = useCallback(() => setIsOpen(false), [])

  const value = useMemo(
    () => ({ isOpen, openFeedback, closeFeedback }),
    [isOpen, openFeedback, closeFeedback]
  )

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <FeedbackDialog open={isOpen} onClose={closeFeedback} />
    </FeedbackContext.Provider>
  )
}

export const useFeedback = () => {
  const context = useContext(FeedbackContext)
  if (!context) throw new Error('useFeedback must be used inside <FeedbackProvider>')
  return context
}
