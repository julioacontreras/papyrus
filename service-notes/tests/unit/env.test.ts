import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * config/env.ts reads the environment at import time, so each case resets the
 * module registry and imports it fresh. PORT is restored afterwards because
 * other suites import env transitively.
 */

const originalPort = process.env.PORT
const originalNodeEnv = process.env.NODE_ENV

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  process.env.PORT = originalPort
  process.env.NODE_ENV = originalNodeEnv
})

describe('env', () => {
  it('parses a valid PORT', async () => {
    process.env.PORT = '7123'
    const { env } = await import('../../src/config/env.js')
    expect(env.port).toBe(7123)
  })

  it('falls back to 6020 when PORT is empty', async () => {
    process.env.PORT = ''
    const { env } = await import('../../src/config/env.js')
    expect(env.port).toBe(6020)
  })

  it('throws on a non-numeric PORT', async () => {
    process.env.PORT = 'not-a-number'
    await expect(import('../../src/config/env.js')).rejects.toThrow(
      /PORT must be a positive integer/,
    )
  })

  it('throws on a non-positive PORT', async () => {
    process.env.PORT = '-1'
    await expect(import('../../src/config/env.js')).rejects.toThrow(
      /PORT must be a positive integer/,
    )
  })

  it('reflects NODE_ENV and isProduction', async () => {
    process.env.PORT = '6020'
    process.env.NODE_ENV = 'production'
    const { env } = await import('../../src/config/env.js')
    expect(env.nodeEnv).toBe('production')
    expect(env.isProduction).toBe(true)
  })

  it('is not production under test', async () => {
    process.env.PORT = '6020'
    const { env } = await import('../../src/config/env.js')
    expect(env.nodeEnv).toBe('test')
    expect(env.isProduction).toBe(false)
  })
})
