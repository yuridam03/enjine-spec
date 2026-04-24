'use client'

import { calculateItemAmount } from '@/lib/purchase-orders/tax-calculator'

import type { PurchaseOrderItemFormValue } from './types'
import { createEmptyItem } from './utils'

interface PurchaseOrderItemsFormProps {
  items: PurchaseOrderItemFormValue[]
  onChange: (items: PurchaseOrderItemFormValue[]) => void
}

function updateItems(
  items: PurchaseOrderItemFormValue[],
  index: number,
  patch: Partial<PurchaseOrderItemFormValue>
) {
  return items.map((item, itemIndex) => {
    if (itemIndex !== index) return item
    const next = { ...item, ...patch }
    return {
      ...next,
      amount: calculateItemAmount(next.quantity, next.unitPrice),
    }
  })
}

export function PurchaseOrderItemsForm({ items, onChange }: PurchaseOrderItemsFormProps) {
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div
          key={`${item.sortOrder}-${index}`}
          className="rounded-lg border border-stone-200 bg-white p-4"
        >
          <div className="grid gap-4 md:grid-cols-6">
            <label className="md:col-span-2">
              <span className="mb-1 block text-sm font-medium text-stone-700">項目名 {index + 1}</span>
              <input
                aria-label={`項目名 ${index + 1}`}
                value={item.description}
                onChange={(event) =>
                  onChange(updateItems(items, index, { description: event.target.value }))
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label>
              <span className="mb-1 block text-sm font-medium text-stone-700">数量 {index + 1}</span>
              <input
                aria-label={`数量 ${index + 1}`}
                type="number"
                min="0"
                value={item.quantity}
                onChange={(event) =>
                  onChange(updateItems(items, index, { quantity: Number(event.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label>
              <span className="mb-1 block text-sm font-medium text-stone-700">単位 {index + 1}</span>
              <input
                aria-label={`単位 ${index + 1}`}
                value={item.unit}
                onChange={(event) =>
                  onChange(updateItems(items, index, { unit: event.target.value }))
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label>
              <span className="mb-1 block text-sm font-medium text-stone-700">単価 {index + 1}</span>
              <input
                aria-label={`単価 ${index + 1}`}
                type="number"
                min="0"
                value={item.unitPrice}
                onChange={(event) =>
                  onChange(updateItems(items, index, { unitPrice: Number(event.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label>
              <span className="mb-1 block text-sm font-medium text-stone-700">税率 {index + 1}</span>
              <select
                aria-label={`税率 ${index + 1}`}
                value={item.taxRate}
                onChange={(event) =>
                  onChange(updateItems(items, index, { taxRate: Number(event.target.value) }))
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value={10}>10%</option>
                <option value={8}>8%</option>
              </select>
            </label>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-sm text-stone-500">金額: {new Intl.NumberFormat('ja-JP').format(item.amount)}円</p>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}
              className="text-sm font-medium text-red-600 hover:text-red-700"
            >
              × 削除
            </button>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...items, createEmptyItem(items.length)])}
        className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
      >
        明細を追加
      </button>
    </div>
  )
}
