import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialsFromEmail, relativeTime } from './utils'

afterEach(() => vi.useRealTimers())

describe('relativeTime', () => {
  function at(now: string, then: string) {
    vi.useFakeTimers({ now: new Date(now) })
    return relativeTime(then)
  }

  it('renders the sidebar meta line for each bucket', () => {
    expect(at('2026-07-21T12:00:00Z', '2026-07-21T11:59:50Z')).toBe('Edited just now')
    expect(at('2026-07-21T12:00:00Z', '2026-07-21T11:58:00Z')).toBe('Edited 2 minutes ago')
    expect(at('2026-07-21T12:00:00Z', '2026-07-21T11:00:00Z')).toBe('Edited 1 hour ago')
    expect(at('2026-07-21T12:00:00Z', '2026-07-20T12:00:00Z')).toBe('Edited yesterday')
    expect(at('2026-07-21T12:00:00Z', '2026-07-18T12:00:00Z')).toBe('Edited 3 days ago')
    expect(at('2026-07-21T12:00:00Z', '2026-07-13T12:00:00Z')).toBe('Edited last week')
  })

  it('takes a custom prefix for the editor byline', () => {
    vi.useFakeTimers({ now: new Date('2026-07-21T12:00:00Z') })
    expect(relativeTime('2026-07-21T11:58:00Z', 'Last edited')).toBe(
      'Last edited 2 minutes ago',
    )
  })

  it('returns an empty string for an unparseable date rather than "Invalid Date"', () => {
    expect(relativeTime('not-a-date')).toBe('')
  })
})

describe('initialsFromEmail', () => {
  it('uses separated name parts when present', () => {
    expect(initialsFromEmail('julio.arias@example.com')).toBe('JA')
    expect(initialsFromEmail('ana-lopez@example.com')).toBe('AL')
  })

  it('falls back to the first two characters', () => {
    expect(initialsFromEmail('alice@example.com')).toBe('AL')
  })
})
