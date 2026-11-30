'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

interface SportsCoverProps {
  src: string | null
  logo: string | null
  alt: string
  label: string
  className?: string
}

export function SportsLogo({
  src,
  label,
  className,
}: {
  src: string | null
  label: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const show = Boolean(src) && !failed

  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/5',
        className,
      )}
    >
      {show ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src as string}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-9 w-9 object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="text-xs font-bold text-white/70">{label}</span>
      )}
    </span>
  )
}

export default function SportsCover({ src, logo, alt, label, className }: SportsCoverProps) {
  const [coverFailed, setCoverFailed] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)
  const showCover = Boolean(src) && !coverFailed
  const showLogo = Boolean(logo) && !logoFailed

  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden bg-[radial-gradient(circle_at_20%_15%,rgba(245,158,11,0.22),transparent_42%),linear-gradient(145deg,#27272a_0%,#111114_55%,#09090b_100%)]',
        className,
      )}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        {showLogo ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={logo as string}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-16 w-16 object-contain opacity-75 sm:h-20 sm:w-20"
            onError={() => setLogoFailed(true)}
          />
        ) : (
          <span
            aria-hidden="true"
            className="font-display text-3xl font-black tracking-tight text-white/25"
          >
            {label}
          </span>
        )}
      </div>

      {showCover ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src as string}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setCoverFailed(true)}
        />
      ) : null}
    </div>
  )
}
