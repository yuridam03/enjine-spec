import { describe, it, expect } from 'vitest'
import { JOB_CATEGORIES, JOB_CATEGORY_VALUES } from './job-categories'

describe('JOB_CATEGORIES', () => {
  it('contains expected categories', () => {
    const expected = [
      '大工', '電気工事', '配管工', '塗装', '鉄筋工',
      '型枠工', '内装工', '土木工事', '足場工', '解体工事',
      '設備工事', '左官', '防水工事', '外構工事', 'その他',
    ]
    expect(JOB_CATEGORY_VALUES).toEqual(expected)
  })

  it('has no duplicates', () => {
    const unique = new Set(JOB_CATEGORY_VALUES)
    expect(unique.size).toBe(JOB_CATEGORY_VALUES.length)
  })

  it('each category has matching value and label', () => {
    for (const cat of JOB_CATEGORIES) {
      expect(cat.value).toBe(cat.label)
    }
  })
})
