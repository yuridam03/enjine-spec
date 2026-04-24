import { describe, expect, it } from 'vitest'
import { calculateItemAmount, calculateTaxSummary } from '@/lib/purchase-orders/tax-calculator'

describe('calculateItemAmount', () => {
  it('floors quantity multiplied by unit price', () => {
    expect(calculateItemAmount(1, 999)).toBe(999)
    expect(calculateItemAmount(1.5, 1000)).toBe(1500)
    expect(calculateItemAmount(1.234, 810)).toBe(999)
    expect(calculateItemAmount(1.005, 1000)).toBe(1005)
  })
})

describe('calculateTaxSummary', () => {
  it('calculates single tax rate summary', () => {
    const summary = calculateTaxSummary([
      { amount: 1000, taxRate: 10 },
      { amount: 500, taxRate: 10 },
    ])

    expect(summary).toEqual({
      subtotalAmount: 1500,
      taxAmount: 150,
      totalAmount: 1650,
      taxBreakdown: [{ taxRate: 10, subtotal: 1500, tax: 150 }],
    })
  })

  it('groups mixed tax rates independently', () => {
    const summary = calculateTaxSummary([
      { amount: 1000, taxRate: 10 },
      { amount: 1000, taxRate: 8 },
      { amount: 500, taxRate: 10 },
    ])

    expect(summary).toEqual({
      subtotalAmount: 2500,
      taxAmount: 230,
      totalAmount: 2730,
      taxBreakdown: [
        { taxRate: 8, subtotal: 1000, tax: 80 },
        { taxRate: 10, subtotal: 1500, tax: 150 },
      ],
    })
  })

  it('handles zero amount rows', () => {
    const summary = calculateTaxSummary([
      { amount: 0, taxRate: 10 },
      { amount: 0, taxRate: 8 },
    ])

    expect(summary).toEqual({
      subtotalAmount: 0,
      taxAmount: 0,
      totalAmount: 0,
      taxBreakdown: [
        { taxRate: 8, subtotal: 0, tax: 0 },
        { taxRate: 10, subtotal: 0, tax: 0 },
      ],
    })
  })

  it('floors fractional tax amounts at each tax rate subtotal', () => {
    expect(calculateTaxSummary([{ amount: 999, taxRate: 10 }]).taxAmount).toBe(99)
    expect(calculateTaxSummary([{ amount: 1001, taxRate: 10 }]).taxAmount).toBe(100)
  })

  it('supports large bigint-safe values', () => {
    const summary = calculateTaxSummary([
      { amount: 1_000_000_000, taxRate: 10 },
      { amount: 2_000_000_000, taxRate: 10 },
    ])

    expect(summary.subtotalAmount).toBe(3_000_000_000)
    expect(summary.taxAmount).toBe(300_000_000)
    expect(summary.totalAmount).toBe(3_300_000_000)
  })

  it('returns all zeros for empty array', () => {
    expect(calculateTaxSummary([])).toEqual({
      subtotalAmount: 0,
      taxAmount: 0,
      totalAmount: 0,
      taxBreakdown: [],
    })
  })
})
