/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  getDaysInMonth,
  getFirstDayOfWeek,
  formatDate,
  isToday,
  isPastDate,
} from '@/lib/availability/calendar-utils'

describe('getDaysInMonth', () => {
  it('returns correct days for each month', () => {
    expect(getDaysInMonth(2026, 1)).toBe(31)
    expect(getDaysInMonth(2026, 2)).toBe(28)
    expect(getDaysInMonth(2026, 3)).toBe(31)
    expect(getDaysInMonth(2026, 4)).toBe(30)
    expect(getDaysInMonth(2026, 5)).toBe(31)
    expect(getDaysInMonth(2026, 6)).toBe(30)
    expect(getDaysInMonth(2026, 7)).toBe(31)
    expect(getDaysInMonth(2026, 8)).toBe(31)
    expect(getDaysInMonth(2026, 9)).toBe(30)
    expect(getDaysInMonth(2026, 10)).toBe(31)
    expect(getDaysInMonth(2026, 11)).toBe(30)
    expect(getDaysInMonth(2026, 12)).toBe(31)
  })

  it('handles leap year February', () => {
    expect(getDaysInMonth(2028, 2)).toBe(29)
    expect(getDaysInMonth(2024, 2)).toBe(29)
  })

  it('handles non-leap year February', () => {
    expect(getDaysInMonth(2025, 2)).toBe(28)
    expect(getDaysInMonth(2026, 2)).toBe(28)
  })
})

describe('getFirstDayOfWeek', () => {
  it('returns correct day of week (0=Sun, 6=Sat)', () => {
    // 2026-03-01 is Sunday
    expect(getFirstDayOfWeek(2026, 3)).toBe(0)
    // 2026-01-01 is Thursday
    expect(getFirstDayOfWeek(2026, 1)).toBe(4)
    // 2026-04-01 is Wednesday
    expect(getFirstDayOfWeek(2026, 4)).toBe(3)
  })
})

describe('formatDate', () => {
  it('formats as YYYY-MM-DD with zero padding', () => {
    expect(formatDate(2026, 3, 5)).toBe('2026-03-05')
    expect(formatDate(2026, 12, 31)).toBe('2026-12-31')
    expect(formatDate(2026, 1, 1)).toBe('2026-01-01')
  })
})

describe('isToday', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns true for today (JST)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
    expect(isToday('2026-03-13')).toBe(true)
  })

  it('returns false for other dates', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
    expect(isToday('2026-03-12')).toBe(false)
    expect(isToday('2026-03-14')).toBe(false)
  })

  it('respects JST timezone boundary', () => {
    vi.useFakeTimers()
    // 2026-03-15 23:30 UTC = 2026-03-16 08:30 JST
    vi.setSystemTime(new Date('2026-03-15T23:30:00Z'))
    expect(isToday('2026-03-16')).toBe(true)
    expect(isToday('2026-03-15')).toBe(false)
  })
})

describe('isPastDate', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns true for past dates', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
    expect(isPastDate('2026-03-12')).toBe(true)
    expect(isPastDate('2026-03-01')).toBe(true)
  })

  it('returns false for today', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
    expect(isPastDate('2026-03-13')).toBe(false)
  })

  it('returns false for future dates', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
    expect(isPastDate('2026-03-14')).toBe(false)
    expect(isPastDate('2026-12-31')).toBe(false)
  })
})
