'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastInput {
  title: string
  description?: string
  tone?: ToastTone
  durationMs?: number
}

interface ToastRecord extends ToastInput {
  id: number
  tone: ToastTone
}

const TONE_STYLES: Record<ToastTone, { icon: ReactNode; accent: string }> = {
  success: {
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />,
    accent: 'border-emerald-400/30',
  },
  error: {
    icon: <AlertTriangle className="h-4 w-4 text-red-300" aria-hidden="true" />,
    accent: 'border-red-400/30',
  },
  info: {
    icon: <Info className="h-4 w-4 text-primary" aria-hidden="true" />,
    accent: 'border-primary/30',
  },
}

type ToastFn = (input: ToastInput) => void

const ToastContext = createContext<ToastFn | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([])
  const [mounted, setMounted] = useState(false)
  const nextId = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    setMounted(true)
    const activeTimers = timers.current
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer))
      activeTimers.clear()
    }
  }, [])

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback<ToastFn>(
    (input) => {
      nextId.current += 1
      const id = nextId.current
      setToasts((current) => [
        ...current.slice(-2),
        { ...input, id, tone: input.tone ?? 'info' },
      ])
      const timer = setTimeout(() => dismiss(id), input.durationMs ?? 4000)
      timers.current.set(id, timer)
    },
    [dismiss]
  )

  const value = useMemo(() => toast, [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted
        ? createPortal(
            <div
              className="pointer-events-none fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-1/2 z-[80] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-3 sm:bottom-5"
              role="status"
              aria-live="polite"
            >
              <AnimatePresence initial={false}>
                {toasts.map((item) => {
                  const tone = TONE_STYLES[item.tone]
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.98 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-zinc-950/95 px-3.5 py-3 text-sm shadow-2xl backdrop-blur-xl ${tone.accent}`}
                    >
                      <span className="mt-0.5">{tone.icon}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-white">{item.title}</p>
                        {item.description ? (
                          <p className="mt-0.5 text-xs leading-5 text-white/60">{item.description}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => dismiss(item.id)}
                        aria-label="Dismiss notification"
                        className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/40 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>,
            document.body
          )
        : null}
    </ToastContext.Provider>
  )
}

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside <ToastProvider>')
  return context
}
