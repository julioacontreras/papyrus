import { afterEach, describe, expect, it, vi } from 'vitest'

// env.ts reads process.env once at import time, so each case resets the module
// registry and re-imports with the environment it wants to observe.
describe('env', () => {
  const originalPort = process.env.PORT

  afterEach(() => {
    if (originalPort === undefined) {
      delete process.env.PORT
    } else {
      process.env.PORT = originalPort
    }
    vi.resetModules()
  })

  it('exposes the values provided by the environment', async () => {
    vi.resetModules()
    const { env } = await import('../src/config/env.js')

    expect(env.stripeSecretKey).toBe('sk_test_dummy')
    expect(env.stripePriceId).toBe('price_test_dummy')
    expect(env.internalApiKey).toBe('test-internal-key')
    expect(env.frontendUrl).toBe('http://frontend.test')
    expect(env.authServiceUrl).toBe('http://auth.test')
    expect(env.nodeEnv).toBe('test')
    expect(env.isProduction).toBe(false)
  })

  it('falls back to the default port when PORT is empty', async () => {
    process.env.PORT = ''
    vi.resetModules()
    const { env } = await import('../src/config/env.js')

    expect(env.port).toBe(6030)
  })

  it('parses a valid PORT', async () => {
    process.env.PORT = '7100'
    vi.resetModules()
    const { env } = await import('../src/config/env.js')

    expect(env.port).toBe(7100)
  })

  it('rejects a non-integer PORT', async () => {
    process.env.PORT = 'abc'
    vi.resetModules()

    await expect(import('../src/config/env.js')).rejects.toThrow(
      '[payments] PORT must be a positive integer, got: abc',
    )
  })

  it('rejects a non-positive PORT', async () => {
    process.env.PORT = '-1'
    vi.resetModules()

    await expect(import('../src/config/env.js')).rejects.toThrow(
      '[payments] PORT must be a positive integer',
    )
  })
})
