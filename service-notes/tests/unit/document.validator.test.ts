import { describe, expect, it } from 'vitest'
import {
  createDocumentSchema,
  updateDocumentSchema,
} from '../../src/validators/document.validator.js'

describe('createDocumentSchema', () => {
  it('accepts an empty object: schema defaults cover a blank document', () => {
    const result = createDocumentSchema.safeParse({})
    expect(result.success).toBe(true)
  })

  it('accepts a valid title and contentJson', () => {
    const result = createDocumentSchema.safeParse({
      title: 'My note',
      contentJson: JSON.stringify({ type: 'doc', content: [] }),
    })
    expect(result.success).toBe(true)
  })

  it('trims the title', () => {
    const result = createDocumentSchema.parse({ title: '  padded  ' })
    expect(result.title).toBe('padded')
  })

  it('rejects a title that trims to empty', () => {
    const result = createDocumentSchema.safeParse({ title: '   ' })
    expect(result.success).toBe(false)
  })

  it('rejects a title longer than 200 characters', () => {
    const result = createDocumentSchema.safeParse({ title: 'a'.repeat(201) })
    expect(result.success).toBe(false)
  })

  it('rejects unknown keys (strict)', () => {
    const result = createDocumentSchema.safeParse({ userId: 'someone-else' })
    expect(result.success).toBe(false)
  })

  it('rejects contentJson that is not valid JSON', () => {
    const result = createDocumentSchema.safeParse({ contentJson: '{not json' })
    expect(result.success).toBe(false)
  })

  it('rejects contentJson that parses to an array', () => {
    const result = createDocumentSchema.safeParse({ contentJson: '[1,2]' })
    expect(result.success).toBe(false)
  })

  it('rejects contentJson that parses to null', () => {
    const result = createDocumentSchema.safeParse({ contentJson: 'null' })
    expect(result.success).toBe(false)
  })

  it('rejects contentJson that parses to a scalar', () => {
    const result = createDocumentSchema.safeParse({ contentJson: '"hello"' })
    expect(result.success).toBe(false)
  })

  it('rejects contentJson over the 512kb ceiling', () => {
    const big = `{"pad":"${'x'.repeat(512 * 1024)}"}`
    const result = createDocumentSchema.safeParse({ contentJson: big })
    expect(result.success).toBe(false)
  })
})

describe('updateDocumentSchema', () => {
  it('rejects an empty object: at least one field is required', () => {
    const result = updateDocumentSchema.safeParse({})
    expect(result.success).toBe(false)
  })

  it('accepts title alone', () => {
    const result = updateDocumentSchema.safeParse({ title: 'Renamed' })
    expect(result.success).toBe(true)
  })

  it('accepts contentJson alone', () => {
    const result = updateDocumentSchema.safeParse({ contentJson: '{}' })
    expect(result.success).toBe(true)
  })

  it('accepts both fields together', () => {
    const result = updateDocumentSchema.safeParse({
      title: 'Renamed',
      contentJson: '{"type":"doc"}',
    })
    expect(result.success).toBe(true)
  })

  it('rejects unknown keys (strict)', () => {
    const result = updateDocumentSchema.safeParse({ title: 'ok', extra: true })
    expect(result.success).toBe(false)
  })
})
