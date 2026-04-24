import { describe, expect, it } from 'vitest'
import {
  adminAntisocialChecksQuerySchema,
  adminCompanyListQuerySchema,
  adminCompanySearchQuerySchema,
  adminRejectBodySchema,
  adminRouteIdSchema,
} from './admin'

describe('admin validation schemas', () => {
  it('sanitizes reject reasons', () => {
    const result = adminRejectBodySchema.parse({
      reason: ' <script>alert(1)</script>差し戻し ',
    })

    expect(result.reason).toBe('alert(1)差し戻し')
  })

  it('rejects invalid admin company list status', () => {
    expect(() =>
      adminCompanyListQuerySchema.parse({ status: 'invalid' })
    ).toThrow('status must be one of: provisional, active, suspended')
  })

  it('rejects invalid antisocial status query', () => {
    expect(() =>
      adminAntisocialChecksQuerySchema.parse({ status: 'pending' })
    ).toThrow('status must be one of: paid, approved, rejected')
  })

  it('parses requireCompanyUser search flag', () => {
    expect(
      adminCompanySearchQuerySchema.parse({
        query: '建設',
        requireCompanyUser: 'true',
      }),
    ).toMatchObject({
      query: '建設',
      requireCompanyUser: true,
      excludeCompanyId: null,
    })

    expect(
      adminCompanySearchQuerySchema.parse({
        query: '建設',
      }).requireCompanyUser,
    ).toBe(false)
  })

  it('validates prefixed route ids', () => {
    expect(() => adminRouteIdSchema('id', 'cmp').parse({ id: 'bad-id' })).toThrow(
      'id must be a valid cmp ID'
    )
  })
})
