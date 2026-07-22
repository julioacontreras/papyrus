import { describe, expect, it } from 'vitest'
import { AppError, isAppError } from '../../src/shared/errors/AppError.js'
import { NotFoundError } from '../../src/shared/errors/NotFoundError.js'

describe('AppError', () => {
  it('carries status, code, and message', () => {
    const error = new AppError(422, 'VALIDATION_ERROR', 'Bad input')
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('Bad input')
    expect(error.name).toBe('AppError')
    expect(error).toBeInstanceOf(Error)
  })
})

describe('NotFoundError', () => {
  it('defaults to 404 NOT_FOUND', () => {
    const error = new NotFoundError()
    expect(error.status).toBe(404)
    expect(error.code).toBe('NOT_FOUND')
    expect(error.message).toBe('Not found')
    expect(error.name).toBe('NotFoundError')
    expect(error).toBeInstanceOf(AppError)
  })

  it('accepts a custom message', () => {
    const error = new NotFoundError('Document not found')
    expect(error.message).toBe('Document not found')
  })
})

describe('isAppError', () => {
  it('recognises AppError and subclasses', () => {
    expect(isAppError(new AppError(401, 'UNAUTHENTICATED', 'nope'))).toBe(true)
    expect(isAppError(new NotFoundError())).toBe(true)
  })

  it('rejects plain errors and non-errors', () => {
    expect(isAppError(new Error('plain'))).toBe(false)
    expect(isAppError('string')).toBe(false)
    expect(isAppError(null)).toBe(false)
    expect(isAppError(undefined)).toBe(false)
  })
})
