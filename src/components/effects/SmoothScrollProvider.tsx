'use client'

import { useEffect } from 'react'

type LenisInstance = {
  raf: (time: number) => void
  destroy: () => void
}

export default function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let instance: LenisInstance | null = null
    let frame = 0
    let cancelled = false

    void import('lenis')
      .then(({ default: Lenis }) => {
        if (cancelled) return
        instance = new Lenis({
          duration: 1.2,
          easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
          orientation: 'vertical',
          gestureOrientation: 'vertical',
          smoothWheel: true,
          touchMultiplier: 2,
        })
        const raf = (time: number) => {
          instance?.raf(time)
          frame = requestAnimationFrame(raf)
        }
        frame = requestAnimationFrame(raf)
      })
      .catch(() => {
        // Smooth scrolling is an enhancement; native scrolling still works.
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      instance?.destroy()
    }
  }, [])

  return <>{children}</>
}
