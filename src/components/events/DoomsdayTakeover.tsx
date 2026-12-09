'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Bell, BellRing, ChevronRight, Play, X } from 'lucide-react'
import { DOOMSDAY_EVENT } from '@/lib/events/doomsday'

const ALERT_KEY = 'movix_doomsday_alert'

type Remaining = {
  days: number
  hours: number
  minutes: number
  seconds: number
}

const pad = (value: number) => String(value).padStart(2, '0')

const toRemaining = (ms: number): Remaining => {
  const total = Math.max(0, Math.floor(ms / 1000))
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor(total / 3_600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60,
  }
}

interface DoomsdayTakeoverProps {
  /** Home hero or the dedicated event page. */
  variant?: 'home' | 'page'
}

export default function DoomsdayTakeover({ variant = 'home' }: DoomsdayTakeoverProps) {
  const [now, setNow] = useState<number | null>(null)
  const [trailerOpen, setTrailerOpen] = useState(false)
  const [alertSet, setAlertSet] = useState(false)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    try {
      setAlertSet(localStorage.getItem(ALERT_KEY) === '1')
    } catch {
      // Storage can be blocked; the alert stays opt-in for the session.
    }
  }, [])

  const closeTrailer = () => setTrailerOpen(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeTrailer()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!trailerOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [trailerOpen])

  const live = now !== null && now >= DOOMSDAY_EVENT.releaseAtMs
  const remaining = now === null ? null : toRemaining(DOOMSDAY_EVENT.releaseAtMs - now)

  const toggleAlert = () => {
    const next = !alertSet
    setAlertSet(next)
    try {
      localStorage.setItem(ALERT_KEY, next ? '1' : '0')
    } catch {
      // Best-effort only.
    }
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => undefined)
    }
  }

  const rise = (delay: number) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const },
        }

  const countdownUnits = remaining
    ? [
        { label: 'Days', value: remaining.days },
        { label: 'Hrs', value: remaining.hours },
        { label: 'Min', value: remaining.minutes },
        { label: 'Sec', value: remaining.seconds },
      ]
    : [
        { label: 'Days', value: null },
        { label: 'Hrs', value: null },
        { label: 'Min', value: null },
        { label: 'Sec', value: null },
      ]

  return (
    <section
      aria-label="Avengers: Doomsday — pre-release takeover"
      className={`relative isolate flex w-full items-center overflow-hidden pb-16 pt-28 sm:min-h-[600px] md:pt-32 ${
        variant === 'page' ? 'min-h-[560px] md:min-h-[700px]' : 'min-h-[540px] md:min-h-[660px]'
      }`}
    >
      <div className="absolute inset-0 z-0">
        <Image
          src={DOOMSDAY_EVENT.heroImage}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[66%_center] brightness-110 animate-[doom-kenburns_40s_ease-in-out_infinite_alternate]"
        />
      </div>

      <div aria-hidden="true" className="absolute inset-0 z-[1] bg-gradient-to-r from-[#020604] via-[#020604]/80 to-[#020604]/10" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 z-[1] h-1/3 bg-gradient-to-b from-[#020604] via-[#020604]/55 to-transparent" />
      <div aria-hidden="true" className="absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_top_left,rgba(2,6,4,0.95),transparent_58%)]" />
      <div aria-hidden="true" className="absolute inset-0 z-[1] bg-[radial-gradient(circle_at_78%_45%,rgba(6,60,46,0.3),transparent_55%)]" />
      <div aria-hidden="true" className="absolute inset-0 z-[1] bg-gradient-to-t from-background via-transparent to-black/30" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-[1] h-24 bg-gradient-to-t from-background to-transparent" />

      <div className="page-shell relative z-10">
        <div className="max-w-2xl">
          <motion.div {...rise(0)} className="mb-4 inline-flex flex-wrap items-center gap-2 border-l-2 border-emerald-800 py-1 pl-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-200/80">
              Pre-release takeover
            </span>
            <span className="hidden text-white/30 sm:inline" aria-hidden="true">·</span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">
              {DOOMSDAY_EVENT.releaseLabel}
            </span>
          </motion.div>

          <motion.h1
            {...rise(0.07)}
            className="font-display text-[clamp(2.5rem,5.6vw,5.25rem)] font-bold leading-[0.96] tracking-[-0.045em] text-white"
          >
            Avengers:{' '}
            <span className="text-emerald-200/90">Doomsday</span>
          </motion.h1>

          <motion.p
            {...rise(0.14)}
            className="mt-5 max-w-xl text-sm leading-7 text-white/70 sm:text-base"
          >
            {DOOMSDAY_EVENT.overview}
          </motion.p>

          <motion.div {...rise(0.2)} className="mt-7">
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-emerald-200/70">
              Doomsday clock
            </p>
            {live ? (
              <div className="mt-2 inline-flex items-center gap-2.5 rounded-full border border-emerald-800 bg-[#041710] px-4 py-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-100">
                  Now in theaters
                </span>
              </div>
            ) : (
              <div
                role="timer"
                aria-label="Countdown to the first show in India"
                className="mt-2 flex flex-wrap items-end gap-2 sm:gap-3"
              >
                {countdownUnits.map((unit, index) => (
                  <div key={unit.label} className="flex items-end gap-2 sm:gap-3">
                    <div className="min-w-[52px] rounded-md border border-emerald-900/80 bg-[#03120c]/90 px-2 py-1.5 text-center sm:min-w-[64px] sm:px-3 sm:py-2">
                      <div className="font-display text-2xl font-semibold tabular-nums text-emerald-100 sm:text-3xl">
                        <span>{unit.value === null ? '--' : pad(unit.value)}</span>
                      </div>
                      <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.18em] text-white/45">
                        {unit.label}
                      </div>
                    </div>
                    {index < countdownUnits.length - 1 && (
                      <span aria-hidden="true" className="pb-6 text-lg font-bold text-emerald-800">
                        :
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.16em] text-white/40">
              {live
                ? 'English · Hindi · Tamil · Telugu'
                : `${DOOMSDAY_EVENT.firstShowLabel} · English, Hindi, Tamil, Telugu`}
            </p>
          </motion.div>

          <motion.div {...rise(0.26)} className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setTrailerOpen(true)}
              className="flex min-h-12 items-center gap-2 rounded-full bg-[#14532d] px-6 py-3 text-sm font-bold text-emerald-50 transition-colors hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
              Watch Final Trailer
            </button>

            {!live && (
              <button
                type="button"
                onClick={toggleAlert}
                aria-pressed={alertSet}
                className={`flex min-h-12 items-center gap-2 rounded-full border px-6 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                  alertSet
                    ? 'border-emerald-800 bg-[#041710] text-emerald-100'
                    : 'border-white/20 bg-black/30 text-white hover:bg-white/10'
                }`}
              >
                {alertSet ? (
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bell className="h-4 w-4" aria-hidden="true" />
                )}
                {alertSet ? 'Alert set · Dec 17' : 'Set Release Alert'}
              </button>
            )}

            <Link
              href={variant === 'home' ? '/events/doomsday' : `/movie/${DOOMSDAY_EVENT.tmdbId}`}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-200/80 transition-colors hover:text-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {variant === 'home' ? 'Event details' : 'Movie details'}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </motion.div>
        </div>
      </div>

      <AnimatePresence>
        {trailerOpen && (
          <motion.div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4"
            initial={reduceMotion ? undefined : { opacity: 0 }}
            animate={reduceMotion ? undefined : { opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            onClick={closeTrailer}
            role="dialog"
            aria-modal="true"
            aria-label="Avengers: Doomsday final trailer"
          >
            <motion.div
              className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-emerald-900/80 bg-black"
              initial={reduceMotion ? undefined : { scale: 0.96, y: 14 }}
              animate={reduceMotion ? undefined : { scale: 1, y: 0 }}
              exit={reduceMotion ? undefined : { scale: 0.97, y: 10 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={closeTrailer}
                aria-label="Close trailer"
                className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white transition-colors hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="aspect-video w-full">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${DOOMSDAY_EVENT.trailerKey}?autoplay=1&rel=0&modestbranding=1`}
                  title="Avengers: Doomsday — Final Trailer"
                  className="h-full w-full"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <span className="sr-only" aria-live="polite">
        {alertSet ? 'Release alert saved on this device for December 17, 12:01 AM IST.' : ''}
      </span>
    </section>
  )
}
