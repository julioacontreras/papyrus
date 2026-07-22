import { describe, expect, it, vi } from 'vitest'
import type { Response } from 'express'
import { fail, ok } from '../../src/utils/response.js'

function fakeResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  return res as unknown as Response & { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> }
}

describe('ok', () => {
  it('sends the status and body as-is', () => {
    const res = fakeResponse()
    ok(res, 201, { document: { id: 'doc-1' } })
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith({ document: { id: 'doc-1' } })
  })
})

describe('fail', () => {
  it('wraps code and message in the error envelope', () => {
    const res = fakeResponse()
    fail(res, 404, 'NOT_FOUND', 'Document not found')
    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'NOT_FOUND', message: 'Document not found' },
    })
  })
})
