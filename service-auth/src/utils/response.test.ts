import type { Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { fail, ok } from './response.js'

function mockResponse() {
  const res = { status: vi.fn(), json: vi.fn() }
  res.status.mockReturnValue(res)
  return res as unknown as Response & { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> }
}

describe('ok', () => {
  it('sends the body with the given status', () => {
    const res = mockResponse()
    ok(res, 201, { user: { id: '1' } })

    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith({ user: { id: '1' } })
  })
})

describe('fail', () => {
  it('wraps code and message in the error envelope', () => {
    const res = mockResponse()
    fail(res, 401, 'UNAUTHENTICATED', 'Authentication required')

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
    })
  })
})
