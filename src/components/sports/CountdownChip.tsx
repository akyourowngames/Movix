'use client'

import { useSyncExternalStore } from 'react'
import { formatCountdown, formatInstant } from '@/lib/sports/format.mjs'
import { cn } from '@/lib/utils'

interface CountdownChipProps {
  startUtc: string | null
  endUtc: string | null
  live: boolean
  timeZone: string
  className?: string
}

let tick = Date.now()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (!timer) {
    timer = setInterval(() => {
      tick = Date.now()
      listeners.forEach((notify) => notify())
    }, 1000)
  }

  return () => {
    listeners.delete(listener)
    if (!listeners.size && timer) {
      clearInterval(timer)
      timer = null
    }
  }
}

const getSnapshot = () => tick
const getServerSnapshot = () => 0

export default function CountdownChip({
  startUtc,
  endUtc,
  live,
  timeZone,
  className,
}: CountdownChipProps) {
  const now = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const start = startUtc ? Date.parse(startUtc) : Number.NaN
  const end = endUtc ? Date.parse(endUtc) : Number.NaN
  const hasStart = Number.isFinite(start)
  const hasEnd = Number.isFinite(end)
  const absolute = hasStart ? formatInstant(startUtc, timeZone) : null

  let text = 'Time TBA'
  let tone = 'border-white/10 bg-black/35 text-white/80'

  if (hasStart && now === 0) {
    text = absolute || 'Time TBA'
  } else if (hasStart && now < start) {
    text = `Starts in ${formatCountdown(start - now)}`
  } else if (hasEnd && now >= end) {
    text = 'Ended'
    tone = 'border-white/10 bg-black/35 text-white/55'
  } else if (live || hasStart) {
    text = 'Live now'
    tone = 'border-red-400/35 bg-red-500/15 text-red-200'
  }

  return (
    <time
      dateTime={startUtc || undefined}
      className={cn(
        'inline-flex min-h-6 items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums',
        tone,
        className,
      )}
      title={absolute ? `Scheduled start: ${absolute}` : undefined}
    >
      {text}
      {hasStart && now > 0 && absolute ? (
        <span className="sr-only"> Scheduled start {absolute}</span>
      ) : null}
    </time>
  )
}
