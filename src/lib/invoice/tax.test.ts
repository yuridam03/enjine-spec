import { describe, expect, it } from 'vitest'
import { calculateInvoiceTotals, calculateItemAmount } from '@/lib/invoice/tax'

describe('calculateItemAmount', () => {
  it('floors quantity multiplied by unit price', () => {
    expect(calculateItemAmount(1, 999)).toBe(999)
    expect(calculateItemAmount(1.5, 333)).toBe(499)
    expect(calculateItemAmount(1.23, 810)).toBe(996)
  })
})

describe('calculateInvoiceTotals', () => {
  it('calculates totals for 10 percent only', () => {
    expect(
      calculateInvoiceTotals([
        { quantity: 2, unitPrice: 5000, taxRate: 10 },
      ])
    ).toEqual({
      subtotalAmount: 10000,
      taxAmount8: 0,
      taxAmount10: 1000,
      totalAmount: 11000,
    })
  })

  it('groups mixed tax rates independently', () => {
    expect(
      calculateInvoiceTotals([
        { quantity: 1, unitPrice: 1000, taxRate: 10 },
        { quantity: 2, unitPrice: 1000, taxRate: 8 },
        { quantity: 1, unitPrice: 500, taxRate: 10 },
      ])
    ).toEqual({
      subtotalAmount: 3500,
      taxAmount8: 160,
      taxAmount10: 150,
      totalAmount: 3810,
    })
  })

  it('floors fractional tax per tax bucket', () => {
    expect(
      calculateInvoiceTotals([
        { quantity: 1, unitPrice: 999, taxRate: 10 },
        { quantity: 1, unitPrice: 999, taxRate: 8 },
      ])
    ).toEqual({
      subtotalAmount: 1998,
      taxAmount8: 79,
      taxAmount10: 99,
      totalAmount: 2176,
    })
  })

  it('returns zeros for empty items', () => {
    expect(calculateInvoiceTotals([])).toEqual({
      subtotalAmount: 0,
      taxAmount8: 0,
      taxAmount10: 0,
      totalAmount: 0,
    })
  })
})
