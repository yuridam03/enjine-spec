export interface TaxSummaryRow {
  taxRate: number
  subtotal: number
  tax: number
}

export interface TaxSummary {
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  taxBreakdown: TaxSummaryRow[]
}

export function calculateItemAmount(quantity: number, unitPrice: number): number {
  return Math.floor(Number((quantity * unitPrice).toFixed(8)))
}

export function calculateTaxSummary(items: { amount: number; taxRate: number }[]): TaxSummary {
  if (items.length === 0) {
    return {
      subtotalAmount: 0,
      taxAmount: 0,
      totalAmount: 0,
      taxBreakdown: [],
    }
  }

  const grouped = new Map<number, number>()
  for (const item of items) {
    grouped.set(item.taxRate, (grouped.get(item.taxRate) ?? 0) + item.amount)
  }

  const taxBreakdown = [...grouped.entries()]
    .sort(([left], [right]) => left - right)
    .map(([taxRate, subtotal]) => ({
      taxRate,
      subtotal,
      tax: Math.floor((subtotal * taxRate) / 100),
    }))

  const subtotalAmount = taxBreakdown.reduce((sum, row) => sum + row.subtotal, 0)
  const taxAmount = taxBreakdown.reduce((sum, row) => sum + row.tax, 0)

  return {
    subtotalAmount,
    taxAmount,
    totalAmount: subtotalAmount + taxAmount,
    taxBreakdown,
  }
}
