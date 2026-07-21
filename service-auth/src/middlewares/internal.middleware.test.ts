import type { Request } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '../shared/errors/AppError.js'
import { requireInternal } from './internal.middleware.js'

// vitest.setup.ts sets INTERNAL_API_KEY before env.ts is imported.
const KEY = 'vitest-internal-key'

function makeRequest(headers: Record<string, string> = {}): Request {
  return {
    header: (name: string) => headers[name.toLowerCase()],
  } as unknown as Request
}

describe('requireInternal', () => {
  it('rejects a request without the header', () => {
    const next = vi.fn()
    requireInternal(makeRequest(), {} as never, next)

    const error = next.mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(401)
    expect(error.code).toBe('UNAUTHENTICATED')
  })

  it('rejects a wrong key', () => {
    const next = vi.fn()
    requireInternal(makeRequest({ 'x-internal-key': 'not-the-key' }), {} as never, next)

    const error = next.mock.calls[0]?.[0] as AppError
    expect(error.code).toBe('UNAUTHENTICATED')
  })

  it('continues when the key matches', () => {
    const next = vi.fn()
    requireInternal(makeRequest({ 'x-internal-key': KEY }), {} as never, next)

    expect(next).toHaveBeenCalledWith()
  })
})
