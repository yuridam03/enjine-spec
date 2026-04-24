export interface InvoiceItemAmountInput {
  quantity: number
  unitPrice: number
  taxRate: 8 | 10
}

export interface InvoiceTotals {
  subtotalAmount: number
  taxAmount8: number
  taxAmount10: number
  totalAmount: number
}

export function calculateItemAmount(quantity: number, unitPrice: number): number {
  return Math.floor(quantity * unitPrice)
}

export function calculateInvoiceTotals(items: InvoiceItemAmountInput[]): InvoiceTotals {
  let subtotalAmount = 0
  let subtotal8 = 0
  let subtotal10 = 0

  for (const item of items) {
    const amount = calculateItemAmount(item.quantity, item.unitPrice)
    subtotalAmount += amount

    if (item.taxRate === 8) {
      subtotal8 += amount
    } else {
      subtotal10 += amount
    }
  }

  const taxAmount8 = Math.floor(subtotal8 * 0.08)
  const taxAmount10 = Math.floor(subtotal10 * 0.1)

  return {
    subtotalAmount,
    taxAmount8,
    taxAmount10,
    totalAmount: subtotalAmount + taxAmount8 + taxAmount10,
  }
}
