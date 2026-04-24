import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  formatZodError,
  paginationSchema,
  parseQuery,
  parseRouteParams,
  prefixedIdSchema,
  sanitizedOptionalString,
  sanitizedRequiredString,
} from './common'

describe('common validation helpers', () => {
  it('sanitizes required strings by stripping html tags and trimming', () => {
    const schema = z.object({
      reason: sanitizedRequiredString('reason', 20),
    })

    const result = schema.parse({ reason: '  <b>Hello</b> world  ' })

    expect(result.reason).toBe('Hello world')
  })

  it('converts blank optional strings to null after sanitizing', () => {
    const schema = z.object({
      note: sanitizedOptionalString('note', 10),
    })

    const result = schema.parse({ note: ' <i> </i> ' })

    expect(result.note).toBeNull()
  })

  it('validates prefixed ids with explicit prefix', () => {
    expect(() =>
      prefixedIdSchema('companyId', 'cmp').parse('usr_TEST000000000000000001')
    ).toThrow('companyId must be a valid cmp ID')
  })

  it('parses query params with coercion', () => {
    const result = parseQuery(
      new URLSearchParams({ page: '2', limit: '30' }),
      paginationSchema
    )

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual({ page: 2, limit: 30 })
    }
  })

  it('parses route params with zod schema', () => {
    const result = parseRouteParams(
      { id: 'cmp_TEST000000000000000001' },
      z.object({ id: prefixedIdSchema('id', 'cmp') })
    )

    expect(result.success).toBe(true)
  })

  it('formats zod error messages from the first issue', () => {
    const parsed = paginationSchema.safeParse({ page: 0, limit: 20 })

    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(formatZodError(parsed.error)).toBe('page must be at least 1')
    }
  })
})
