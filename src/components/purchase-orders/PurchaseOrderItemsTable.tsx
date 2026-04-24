import { formatCurrency } from './utils'
import type { PurchaseOrderItemFormValue } from './types'

interface PurchaseOrderItemsTableProps {
  items: PurchaseOrderItemFormValue[]
}

export function PurchaseOrderItemsTable({ items }: PurchaseOrderItemsTableProps) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-stone-500">
        明細はまだありません
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-stone-50 text-left text-stone-500">
          <tr>
            <th className="px-4 py-3 font-medium">項目</th>
            <th className="px-4 py-3 font-medium">数量</th>
            <th className="px-4 py-3 font-medium">単位</th>
            <th className="px-4 py-3 font-medium">単価</th>
            <th className="px-4 py-3 font-medium">税率</th>
            <th className="px-4 py-3 text-right font-medium">金額</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={`${item.sortOrder}-${item.description}`} className="border-t border-stone-200">
              <td className="px-4 py-3 text-stone-900">{item.description || '未入力'}</td>
              <td className="px-4 py-3 text-stone-700">{item.quantity}</td>
              <td className="px-4 py-3 text-stone-700">{item.unit || '-'}</td>
              <td className="px-4 py-3 text-stone-700">{formatCurrency(item.unitPrice)}</td>
              <td className="px-4 py-3 text-stone-700">{item.taxRate}%</td>
              <td className="px-4 py-3 text-right font-medium text-stone-900">
                {formatCurrency(item.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
