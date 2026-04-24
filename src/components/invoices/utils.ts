import { calculateInvoiceTotals } from '@/lib/invoice/tax'

import type { InvoiceItemFormValue } from './types'

export function createEmptyInvoiceItem(sortOrder: number): InvoiceItemFormValue {
  return {
    description: '',
    quantity: 1,
    unit: '',
    unitPrice: 0,
    taxRate: 10,
    amount: 0,
    sortOrder,
  }
}

export function normalizeInvoiceItems(items: InvoiceItemFormValue[]): InvoiceItemFormValue[] {
  return items.map((item, index) => {
    const quantity = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0
    const unitPrice = Number.isFinite(item.unitPrice) && item.unitPrice > 0 ? item.unitPrice : 0

    return {
      ...item,
      quantity,
      unitPrice,
      amount: Math.floor(quantity * unitPrice),
      sortOrder: index,
    }
  })
}

export function summarizeInvoiceItems(items: InvoiceItemFormValue[]) {
  return calculateInvoiceTotals(
    items.map((item) => ({
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
    }))
  )
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  })
    .format(value)
    .replace('￥', '¥')
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '未設定'
  return value.replace(/-/g, '/')
}
