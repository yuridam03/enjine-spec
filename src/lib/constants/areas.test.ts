import { describe, it, expect } from 'vitest'
import { AREAS, AREA_VALUES } from './areas'

describe('AREAS', () => {
  it('contains exactly 47 prefectures', () => {
    expect(AREA_VALUES).toHaveLength(47)
  })

  it('has no duplicates', () => {
    const unique = new Set(AREA_VALUES)
    expect(unique.size).toBe(47)
  })

  it('every value ends with 都/道/府/県', () => {
    for (const value of AREA_VALUES) {
      expect(value).toMatch(/[都道府県]$/)
    }
  })

  it('contains known prefectures', () => {
    expect(AREA_VALUES).toContain('東京都')
    expect(AREA_VALUES).toContain('北海道')
    expect(AREA_VALUES).toContain('大阪府')
    expect(AREA_VALUES).toContain('京都府')
    expect(AREA_VALUES).toContain('沖縄県')
  })

  it('each area has matching value and label', () => {
    for (const area of AREAS) {
      expect(area.value).toBe(area.label)
    }
  })
})
