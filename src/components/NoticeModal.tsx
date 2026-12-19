'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'

interface NoticeModalProps {
  open: boolean
  onDismiss: () => void
  labelledBy: string
  icon: ReactNode
  title: string
  eyebrow: string
  dismissLabel: string
  footer?: ReactNode
  children: ReactNode
}

export default function NoticeModal({
  open,
  onDismiss,
  labelledBy,
  icon,
  title,
  eyebrow,
  dismissLabel,
  footer,
  children,
}: NoticeModalProps) {
  const reduceMotion = useReducedMotion()
  const panelRef = useRef<HTMLDivElement>(null)
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissRef.current()
    }
    window.addEventListener('keydown', handleKey)
    const frame = window.requestAnimationFrame(() => panelRef.current?.focus())
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKey)
      window.cancelAnimationFrame(frame)
    }
  }, [open])

  if (typeof document === 'undefined') return null

  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 380, damping: 30, mass: 0.9 }

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="notice-modal"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) dismissRef.current()
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-primary/25 bg-zinc-950/95 p-5 shadow-[0_28px_90px_-24px_rgba(0,0,0,0.95)] outline-none sm:max-h-[85dvh] sm:p-6"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={transition}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  {icon}
                </span>
                <div className="min-w-0">
                  <h2
                    id={labelledBy}
                    className="font-display text-xl font-semibold leading-tight text-white"
                  >
                    {title}
                  </h2>
                  <p className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-white/35">
                    {eyebrow}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissRef.current()}
                aria-label={dismissLabel}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">{children}</div>

            {footer ? <div className="mt-5">{footer}</div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}
