import { describe, expect, it } from 'vitest'
import {
  buildCompanySearchParams,
  canonicalizeCompanySearchParams,
  parseCompanySearchFilterValues,
  resolveCompanyVerifiedOnly,
} from './query-state'

describe('query-state', () => {
  it('defaults verifiedOnly to true when no params are present', () => {
    expect(resolveCompanyVerifiedOnly(new URLSearchParams())).toBe(true)
  })

  it('prefers explicit verifiedOnly over legacy badge params', () => {
    const params = new URLSearchParams({
      verifiedOnly: 'false',
      identityVerified: 'true',
    })

    expect(resolveCompanyVerifiedOnly(params)).toBe(false)
  })

  it('turns verifiedOnly off when badgeTypes are selected', () => {
    const filters = parseCompanySearchFilterValues(
      new URLSearchParams({
        badgeTypes: 'ccus,insurance',
      }),
    )

    expect(filters.verifiedOnly).toBe(false)
    expect(filters.badgeTypes).toEqual(['ccus', 'insurance'])
  })

  it('writes only verifiedOnly=false for explicit opt-out', () => {
    const params = buildCompanySearchParams({
      jobCategory: '',
      qualifications: '',
      constructionContent: '',
      receivingInterest: '',
      location: '',
      availableFrom: '',
      availableTo: '',
      verifiedOnly: false,
      badgeTypes: [],
    })

    expect(params.toString()).toBe('verifiedOnly=false')
  })

  it('canonicalizes legacy badge params to the new verifiedOnly contract', () => {
    const params = canonicalizeCompanySearchParams(
      new URLSearchParams({
        hasAnyBadge: 'true',
        sort: 'rating',
      }),
    )

    expect(params.toString()).toBe('sort=rating')
  })
})
