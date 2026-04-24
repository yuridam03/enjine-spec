/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { validateSearchParams } from '@/lib/search/validation'

function params(obj: Record<string, string> = {}): URLSearchParams {
  return new URLSearchParams(obj)
}

describe('validateSearchParams', () => {
  // --- Default values ---
  it('returns defaults when no params provided', () => {
    const result = validateSearchParams(params())
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.jobCategory).toBeNull()
    expect(result.qualifications).toBeNull()
    expect(result.constructionContent).toBeNull()
    expect(result.receivingInterest).toBeNull()
    expect(result.location).toBeNull()
    expect(result.availableFrom).toBeNull()
    expect(result.availableTo).toBeNull()
    expect(result.verifiedOnly).toBe(true)
    expect(result.sort).toBe('receiving_interest')
    expect(result.page).toBe(1)
    expect(result.limit).toBe(20)
  })

  // --- String params ---
  it('parses jobCategory', () => {
    const result = validateSearchParams(params({ jobCategory: '大工' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.jobCategory).toBe('大工')
  })

  it('trims string params and converts empty to null', () => {
    const result = validateSearchParams(params({ jobCategory: '  ' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.jobCategory).toBeNull()
  })

  it('rejects jobCategory exceeding 100 chars', () => {
    const result = validateSearchParams(params({ jobCategory: 'a'.repeat(101) }))
    expect(result).toHaveProperty('error')
  })

  it('parses location', () => {
    const result = validateSearchParams(params({ location: '東京都渋谷区' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.location).toBe('東京都渋谷区')
  })

  it('rejects location exceeding 200 chars', () => {
    const result = validateSearchParams(params({ location: 'a'.repeat(201) }))
    expect(result).toHaveProperty('error')
  })

  it('parses constructionContent', () => {
    const result = validateSearchParams(params({ constructionContent: '木造住宅' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.constructionContent).toBe('木造住宅')
  })

  it('rejects constructionContent exceeding 200 chars', () => {
    const result = validateSearchParams(params({ constructionContent: 'a'.repeat(201) }))
    expect(result).toHaveProperty('error')
  })

  // --- Qualifications ---
  it('parses comma-separated qualifications', () => {
    const result = validateSearchParams(params({ qualifications: '一級建築士,電気工事士' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.qualifications).toEqual(['一級建築士', '電気工事士'])
  })

  it('trims qualification elements and removes empty', () => {
    const result = validateSearchParams(params({ qualifications: ' 一級建築士 , , 電気工事士 ' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.qualifications).toEqual(['一級建築士', '電気工事士'])
  })

  it('normalizes empty qualifications to null', () => {
    const result = validateSearchParams(params({ qualifications: ',' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.qualifications).toBeNull()
  })

  it('normalizes blank qualifications to null', () => {
    const result = validateSearchParams(params({ qualifications: '' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.qualifications).toBeNull()
  })

  it('rejects qualifications exceeding 10 items', () => {
    const quals = Array.from({ length: 11 }, (_, i) => `資格${i}`).join(',')
    const result = validateSearchParams(params({ qualifications: quals }))
    expect(result).toHaveProperty('error')
  })

  it('rejects qualification element exceeding 100 chars', () => {
    const result = validateSearchParams(params({ qualifications: 'a'.repeat(101) }))
    expect(result).toHaveProperty('error')
  })

  // --- Receiving interest ---
  it('parses valid receivingInterest values', () => {
    for (const val of ['urgent', 'soon', 'if_timing']) {
      const result = validateSearchParams(params({ receivingInterest: val }))
      expect(result).not.toHaveProperty('error')
      if ('error' in result) return
      expect(result.receivingInterest).toBe(val)
    }
  })

  it('rejects invalid receivingInterest', () => {
    const result = validateSearchParams(params({ receivingInterest: 'invalid' }))
    expect(result).toHaveProperty('error')
  })

  // --- Date params ---
  it('parses availableFrom and availableTo', () => {
    const result = validateSearchParams(params({
      availableFrom: '2026-04-01',
      availableTo: '2026-04-30',
    }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.availableFrom).toBe('2026-04-01')
    expect(result.availableTo).toBe('2026-04-30')
  })

  it('rejects invalid date format', () => {
    const result = validateSearchParams(params({ availableFrom: '2026/04/01' }))
    expect(result).toHaveProperty('error')
  })

  it('rejects availableFrom after availableTo', () => {
    const result = validateSearchParams(params({
      availableFrom: '2026-05-01',
      availableTo: '2026-04-01',
    }))
    expect(result).toHaveProperty('error')
  })

  it('normalizes availableTo without availableFrom to null', () => {
    const result = validateSearchParams(params({ availableTo: '2026-04-30' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.availableFrom).toBeNull()
    expect(result.availableTo).toBeNull()
  })

  // --- Verified filter params ---
  it('treats explicit verifiedOnly=false as opt-out', () => {
    const result = validateSearchParams(params({ verifiedOnly: 'false' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.verifiedOnly).toBe(false)
  })

  it('treats legacy badge params as verifiedOnly=true', () => {
    const result = validateSearchParams(params({ identityVerified: 'true' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.verifiedOnly).toBe(true)
  })

  it('prefers explicit verifiedOnly over legacy params', () => {
    const result = validateSearchParams(
      params({ verifiedOnly: 'false', antiSocialChecked: 'true' }),
    )
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.verifiedOnly).toBe(false)
  })

  it('turns verifiedOnly off when badgeTypes are selected', () => {
    const result = validateSearchParams(params({ badgeTypes: 'ccus' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.verifiedOnly).toBe(false)
  })

  // --- Sort ---
  it('parses valid sort values', () => {
    for (const val of ['receiving_interest', 'rating', 'newest']) {
      const result = validateSearchParams(params({ sort: val }))
      expect(result).not.toHaveProperty('error')
      if ('error' in result) return
      expect(result.sort).toBe(val)
    }
  })

  it('rejects invalid sort value', () => {
    const result = validateSearchParams(params({ sort: 'invalid' }))
    expect(result).toHaveProperty('error')
  })

  // --- Pagination ---
  it('parses page and limit', () => {
    const result = validateSearchParams(params({ page: '3', limit: '50' }))
    expect(result).not.toHaveProperty('error')
    if ('error' in result) return
    expect(result.page).toBe(3)
    expect(result.limit).toBe(50)
  })

  it('rejects page less than 1', () => {
    const result = validateSearchParams(params({ page: '0' }))
    expect(result).toHaveProperty('error')
  })

  it('rejects page greater than 100', () => {
    const result = validateSearchParams(params({ page: '101' }))
    expect(result).toHaveProperty('error')
  })

  it('rejects limit less than 1', () => {
    const result = validateSearchParams(params({ limit: '0' }))
    expect(result).toHaveProperty('error')
  })

  it('rejects limit greater than 50', () => {
    const result = validateSearchParams(params({ limit: '51' }))
    expect(result).toHaveProperty('error')
  })

  it('rejects non-integer page', () => {
    const result = validateSearchParams(params({ page: '1.5' }))
    expect(result).toHaveProperty('error')
  })
})
