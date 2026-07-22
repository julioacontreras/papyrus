import { Feather } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** Pill badge — plan status, "Everything unlocked", "Subscription required". */
export function Badge({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-s2 rounded-full px-s3 py-s1 text-xs font-semibold',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Brand({
  size = 24,
  to = '/',
  className,
}: {
  size?: number
  to?: string | null
  className?: string
}) {
  const content = (
    <>
      <Feather
        size={size * 0.9}
        className="text-accent-ink"
        strokeWidth={2}
        aria-hidden
      />
      <span
        className="font-display font-bold text-ink"
        style={{ fontSize: size }}
      >
        Papyrus
      </span>
    </>
  )
  const classes = cn('inline-flex items-center gap-s2', className)

  return to ? (
    <Link to={to} className={classes} aria-label="Papyrus home">
      {content}
    </Link>
  ) : (
    <span className={classes}>{content}</span>
  )
}

/** The 280° arc ring from screen 07, as a spinner. */
export function Spinner({
  size = 56,
  className,
}: {
  size?: number
  className?: string
}) {
  const stroke = Math.max(2, size * 0.11)
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn('animate-spin text-accent-ink', className)}
      role="status"
      aria-label="Loading"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        // 280° of 360° visible, matching the design's sweepAngle.
        strokeDasharray={`${circumference * (280 / 360)} ${circumference}`}
      />
    </svg>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('animate-pulse rounded-sm bg-surface-sunken', className)}
      aria-hidden
    />
  )
}
