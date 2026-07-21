/**
 * Minimal console wrapper so every line carries the service prefix and log
 * sites stay grep-able by level. Swappable for a structured logger later
 * without touching call sites.
 */
const PREFIX = '[notes]'

export const logger = {
  info(message: string, ...rest: unknown[]): void {
    console.log(`${PREFIX} ${message}`, ...rest)
  },
  warn(message: string, ...rest: unknown[]): void {
    console.warn(`${PREFIX} ${message}`, ...rest)
  },
  error(message: string, ...rest: unknown[]): void {
    console.error(`${PREFIX} ${message}`, ...rest)
  },
}
