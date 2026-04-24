import { describe, it, expect } from 'vitest'
import { validateSearchParams } from './validation'
import type { SearchCompaniesParams } from './validation'

function makeParams(overrides: Record<string, string> = {}): URLSearchParams {
  return new URLSearchParams(overrides)
}

describe('validateSearchParams — badge filter params', () => {
  it('defaults verifiedOnly to true when no params are provided', () => {
    const result = validateSearchParams(makeParams()) as SearchCompaniesParams
    expect(result.verifiedOnly).toBe(true)
  })

  it('treats legacy true params as verifiedOnly=true', () => {
    const result = validateSearchParams(makeParams({ hasAnyBadge: 'true' })) as SearchCompaniesParams
    expect(result.verifiedOnly).toBe(true)
  })

  it('treats explicit verifiedOnly=false as opt-out', () => {
    const result = validateSearchParams(makeParams({ verifiedOnly: 'false' })) as SearchCompaniesParams
    expect(result.verifiedOnly).toBe(false)
  })

  it('prefers explicit verifiedOnly over legacy params', () => {
    const result = validateSearchParams(
      makeParams({ verifiedOnly: 'false', identityVerified: 'true' }),
    ) as SearchCompaniesParams
    expect(result.verifiedOnly).toBe(false)
  })

  it('turns verifiedOnly off when badgeTypes are selected', () => {
    const result = validateSearchParams(makeParams({ badgeTypes: 'ccus' })) as SearchCompaniesParams
    expect(result.verifiedOnly).toBe(false)
  })

  it('defaults badgeTypes to null when not provided', () => {
    const result = validateSearchParams(makeParams()) as SearchCompaniesParams
    expect(result.badgeTypes).toBeNull()
  })

  it('parses single badgeTypes value', () => {
    const result = validateSearchParams(makeParams({ badgeTypes: 'ccus' })) as SearchCompaniesParams
    expect(result.badgeTypes).toEqual(['ccus'])
  })

  it('parses comma-separated badgeTypes', () => {
    const result = validateSearchParams(
      makeParams({ badgeTypes: 'identity,ccus,insurance' })
    ) as SearchCompaniesParams
    expect(result.badgeTypes).toEqual(['identity', 'ccus', 'insurance'])
  })

  it('returns null for empty badgeTypes string', () => {
    const result = validateSearchParams(makeParams({ badgeTypes: '' })) as SearchCompaniesParams
    expect(result.badgeTypes).toBeNull()
  })

  it('returns null for badgeTypes with only whitespace/commas', () => {
    const result = validateSearchParams(makeParams({ badgeTypes: ' , , ' })) as SearchCompaniesParams
    expect(result.badgeTypes).toBeNull()
  })

  it('returns error for invalid badge type', () => {
    const result = validateSearchParams(makeParams({ badgeTypes: 'identity,invalid_type' }))
    expect('error' in result).toBe(true)
    if ('error' in result) {
      expect(result.error).toContain('badgeTypes')
    }
  })

  it('accepts all 7 valid badge types', () => {
    const allTypes = 'identity,corporate,construction_license,insurance,ccus,greensite,antisocial'
    const result = validateSearchParams(makeParams({ badgeTypes: allTypes })) as SearchCompaniesParams
    expect(result.badgeTypes).toEqual([
      'identity', 'corporate', 'construction_license', 'insurance', 'ccus', 'greensite', 'antisocial',
    ])
  })

  it('returns error for too many badgeTypes (>7)', () => {
    const types = 'identity,corporate,construction_license,insurance,ccus,greensite,antisocial,extra'
    const result = validateSearchParams(makeParams({ badgeTypes: types }))
    expect('error' in result).toBe(true)
  })

  it('trims whitespace in badgeTypes', () => {
    const result = validateSearchParams(
      makeParams({ badgeTypes: ' ccus , insurance ' })
    ) as SearchCompaniesParams
    expect(result.badgeTypes).toEqual(['ccus', 'insurance'])
  })
})
