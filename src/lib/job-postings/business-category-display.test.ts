import { describe, expect, it } from 'vitest'
import {
  getJobPostingBusinessCategoryGroups,
  hasJobPostingBusinessCategoryRegistration,
} from './business-category-display'

describe('job posting business category display helpers', () => {
  it('returns grouped labels when category codes exist', () => {
    const groups = getJobPostingBusinessCategoryGroups({
      businessCategoryLargeCodes: ['large_02'],
      businessCategorySmallCodes: ['small_02_01'],
    })

    expect(groups).toEqual([
      {
        code: 'large_02',
        label: '建築工事業',
        children: ['建築一式工事'],
      },
    ])
    expect(
      hasJobPostingBusinessCategoryRegistration({
        businessCategoryLargeCodes: ['large_02'],
        businessCategorySmallCodes: ['small_02_01'],
      }),
    ).toBe(true)
  })

  it('treats empty category codes as unregistered', () => {
    expect(
      getJobPostingBusinessCategoryGroups({
        businessCategoryLargeCodes: [],
        businessCategorySmallCodes: [],
      }),
    ).toEqual([])
    expect(
      hasJobPostingBusinessCategoryRegistration({
        businessCategoryLargeCodes: [],
        businessCategorySmallCodes: [],
      }),
    ).toBe(false)
  })
})
