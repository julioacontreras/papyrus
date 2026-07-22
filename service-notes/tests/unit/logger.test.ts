import { afterEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../src/utils/logger.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('logger', () => {
  it('prefixes info lines with [notes]', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    logger.info('started', { port: 6020 })
    expect(spy).toHaveBeenCalledWith('[notes] started', { port: 6020 })
  })

  it('prefixes warn lines with [notes]', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    logger.warn('slow query')
    expect(spy).toHaveBeenCalledWith('[notes] slow query')
  })

  it('prefixes error lines with [notes]', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const boom = new Error('boom')
    logger.error('unhandled error', boom)
    expect(spy).toHaveBeenCalledWith('[notes] unhandled error', boom)
  })
})
