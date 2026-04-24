import { describe, expect, it } from 'vitest'

import {
  formatCapitalAmountInManYen,
  manYenToYen,
  yenToManYen,
} from '@/lib/companies/capital'

describe('capital helpers', () => {
  it('formats yen to man-yen input strings', () => {
    expect(yenToManYen(1000000)).toBe('100')
    expect(yenToManYen(1234500)).toBe('123.45')
    expect(yenToManYen(null)).toBe('')
  })

  it('parses man-yen input back to yen integers', () => {
    expect(manYenToYen('100')).toBe(1000000)
    expect(manYenToYen('123.45')).toBe(1234500)
    expect(manYenToYen('')).toBeNull()
    expect(manYenToYen('1.234')).toBeNull()
  })

  it('formats display labels in man-yen', () => {
    expect(formatCapitalAmountInManYen(10000000)).toBe('1000万円')
    expect(formatCapitalAmountInManYen(1234500)).toBe('123.45万円')
    expect(formatCapitalAmountInManYen(null)).toBeNull()
  })
})
