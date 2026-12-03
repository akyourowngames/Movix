'use client'

interface XpProgressBarProps {
  /** 0..1 */
  value: number
  label?: string
  className?: string
}

export const XpProgressBar = ({ value, label, className }: XpProgressBarProps) => {
  const percent = Math.min(100, Math.max(0, Math.round(value * 100)))

  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={label ?? 'Level progress'}
        className="h-2.5 w-full overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-primary/60 transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
