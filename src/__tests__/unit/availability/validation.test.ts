/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  validateAvailabilityInput,
  isValidDateString,
  daysBetween,
  addDays,
  getTodayJST,
} from '@/lib/availability/validation'

describe('getTodayJST', () => {
  it('returns a YYYY-MM-DD formatted string', () => {
    const today = getTodayJST()
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('returns JST date (UTC+9)', () => {
    // Mock a time that is different day in UTC vs JST
    // 2026-03-15 23:30 UTC = 2026-03-16 08:30 JST
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-15T23:30:00Z'))
    expect(getTodayJST()).toBe('2026-03-16')
    vi.useRealTimers()
  })
})

describe('isValidDateString', () => {
  it('accepts valid YYYY-MM-DD dates', () => {
    expect(isValidDateString('2026-03-15')).toBe(true)
    expect(isValidDateString('2026-01-01')).toBe(true)
    expect(isValidDateString('2026-12-31')).toBe(true)
    expect(isValidDateString('2026-02-28')).toBe(true)
  })

  it('accepts leap year date', () => {
    expect(isValidDateString('2028-02-29')).toBe(true)
  })

  it('rejects invalid format', () => {
    expect(isValidDateString('2026/03/15')).toBe(false)
    expect(isValidDateString('03-15-2026')).toBe(false)
    expect(isValidDateString('20260315')).toBe(false)
    expect(isValidDateString('2026-3-15')).toBe(false)
    expect(isValidDateString('2026-03-5')).toBe(false)
    expect(isValidDateString('')).toBe(false)
    expect(isValidDateString('not-a-date')).toBe(false)
  })

  it('rejects non-existent dates', () => {
    expect(isValidDateString('2026-02-29')).toBe(false) // not leap year
    expect(isValidDateString('2026-13-01')).toBe(false)
    expect(isValidDateString('2026-00-01')).toBe(false)
    expect(isValidDateString('2026-02-30')).toBe(false)
    expect(isValidDateString('2026-04-31')).toBe(false)
  })
})

describe('daysBetween', () => {
  it('calculates days between two dates', () => {
    expect(daysBetween('2026-03-01', '2026-03-31')).toBe(30)
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364)
    expect(daysBetween('2026-03-15', '2026-03-15')).toBe(0)
  })

  it('returns negative for reversed dates', () => {
    expect(daysBetween('2026-03-31', '2026-03-01')).toBe(-30)
  })
})

describe('addDays', () => {
  it('adds days to a date string', () => {
    expect(addDays('2026-03-01', 30)).toBe('2026-03-31')
    expect(addDays('2026-01-01', 365)).toBe('2027-01-01')
  })

  it('handles month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
  })

  it('handles negative days', () => {
    expect(addDays('2026-03-15', -1)).toBe('2026-03-14')
  })
})

describe('validateAvailabilityInput', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Set to 2026-03-13 12:00 JST (03:00 UTC)
    vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // --- Success cases ---

  it('accepts valid dates (future)', () => {
    const result = validateAvailabilityInput({
      dates: ['2026-03-14', '2026-03-15', '2026-03-20'],
    })
    expect(result).toEqual({
      dates: ['2026-03-14', '2026-03-15', '2026-03-20'],
    })
  })

  it('accepts today (JST)', () => {
    const result = validateAvailabilityInput({
      dates: ['2026-03-13'],
    })
    expect(result).toEqual({ dates: ['2026-03-13'] })
  })

  it('accepts 93 dates (max)', () => {
    const dates: string[] = []
    for (let i = 0; i < 93; i++) {
      dates.push(addDays('2026-03-13', i))
    }
    const result = validateAvailabilityInput({ dates })
    expect('error' in result).toBe(false)
    expect((result as { dates: string[] }).dates).toHaveLength(93)
  })

  it('accepts past dates when allowPastDates is true', () => {
    const result = validateAvailabilityInput(
      { dates: ['2026-03-01', '2026-03-12'] },
      { allowPastDates: true }
    )
    expect(result).toEqual({ dates: ['2026-03-01', '2026-03-12'] })
  })

  // --- Error cases ---

  it('rejects null body', () => {
    const result = validateAvailabilityInput(null)
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('rejects non-object body', () => {
    const result = validateAvailabilityInput('string')
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('rejects missing dates field', () => {
    const result = validateAvailabilityInput({})
    expect(result).toEqual({ error: 'dates must be an array' })
  })

  it('rejects dates that is not an array', () => {
    const result = validateAvailabilityInput({ dates: 'not-array' })
    expect(result).toEqual({ error: 'dates must be an array' })
  })

  it('rejects empty dates array', () => {
    const result = validateAvailabilityInput({ dates: [] })
    expect(result).toEqual({ error: 'dates must not be empty' })
  })

  it('rejects more than 93 dates', () => {
    const dates: string[] = []
    for (let i = 0; i < 94; i++) {
      dates.push(addDays('2026-03-13', i))
    }
    const result = validateAvailabilityInput({ dates })
    expect(result).toEqual({ error: 'dates must not exceed 93 items' })
  })

  it('rejects invalid date format', () => {
    const result = validateAvailabilityInput({
      dates: ['2026/03/15'],
    })
    expect(result).toEqual({
      error: 'Invalid date format: 2026/03/15 (expected YYYY-MM-DD)',
    })
  })

  it('rejects non-existent date', () => {
    const result = validateAvailabilityInput({
      dates: ['2026-02-30'],
    })
    expect(result).toEqual({
      error: 'Invalid date format: 2026-02-30 (expected YYYY-MM-DD)',
    })
  })

  it('rejects duplicate dates', () => {
    const result = validateAvailabilityInput({
      dates: ['2026-03-15', '2026-03-15'],
    })
    expect(result).toEqual({ error: 'Duplicate date: 2026-03-15' })
  })

  it('rejects past dates by default', () => {
    const result = validateAvailabilityInput({
      dates: ['2026-03-12'],
    })
    expect(result).toEqual({ error: 'Past date not allowed: 2026-03-12' })
  })

  it('rejects past dates when allowPastDates is false', () => {
    const result = validateAvailabilityInput(
      { dates: ['2026-03-12'] },
      { allowPastDates: false }
    )
    expect(result).toEqual({ error: 'Past date not allowed: 2026-03-12' })
  })

  it('rejects non-string date elements', () => {
    const result = validateAvailabilityInput({
      dates: [123],
    })
    expect(result).toEqual({
      error: 'Invalid date format: 123 (expected YYYY-MM-DD)',
    })
  })
})
