import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** "Edited 2 minutes ago" — the sidebar meta line from the design. */
export function relativeTime(iso: string, prefix = 'Edited'): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000))

  if (seconds < 45) return `${prefix} just now`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${prefix} ${plural(minutes, 'minute')} ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${prefix} ${plural(hours, 'hour')} ago`
  const days = Math.round(hours / 24)
  if (days === 1) return `${prefix} yesterday`
  if (days < 7) return `${prefix} ${days} days ago`
  if (days < 14) return `${prefix} last week`
  const weeks = Math.round(days / 7)
  if (weeks < 5) return `${prefix} ${weeks} weeks ago`
  return `${prefix} on ${new Date(iso).toLocaleDateString()}`
}

function plural(n: number, unit: string) {
  return `${n} ${unit}${n === 1 ? '' : 's'}`
}

/** Two-letter avatar initials derived from the email local part. */
export function initialsFromEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._-]+/).filter(Boolean)
  const letters =
    parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)
  return letters.toUpperCase() || '??'
}
