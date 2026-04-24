import { calculateItemAmount, calculateTaxSummary } from '@/lib/purchase-orders/tax-calculator'

import type { PurchaseOrderItemFormValue } from './types'

export function createEmptyItem(sortOrder: number): PurchaseOrderItemFormValue {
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

export function normalizeItems(items: PurchaseOrderItemFormValue[]): PurchaseOrderItemFormValue[] {
  return items.map((item, index) => ({
    ...item,
    quantity: Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0,
    unitPrice: Number.isFinite(item.unitPrice) && item.unitPrice > 0 ? item.unitPrice : 0,
    amount: calculateItemAmount(
      Number.isFinite(item.quantity) ? item.quantity : 0,
      Number.isFinite(item.unitPrice) ? item.unitPrice : 0
    ),
    sortOrder: index,
  }))
}

export function summarizeItems(items: PurchaseOrderItemFormValue[]) {
  return calculateTaxSummary(
    items.map((item) => ({
      amount: item.amount,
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

export function getApplicationLabel(application: {
  project: { title: string }
  applicantCompany: { name: string }
}): string {
  return `${application.project.title} — ${application.applicantCompany.name}`
}
