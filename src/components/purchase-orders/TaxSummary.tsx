import type { TaxSummary as TaxSummaryType } from '@/lib/purchase-orders/tax-calculator'

import { formatCurrency } from './utils'

interface TaxSummaryProps {
  summary: TaxSummaryType
}

export function TaxSummary({ summary }: TaxSummaryProps) {
  return (
    <div className="rounded-lg border border-stone-200 bg-stone-50 p-4">
      <div className="space-y-2 text-sm">
        {summary.taxBreakdown.map((row) => (
          <div key={row.taxRate} className="flex items-center justify-between">
            <span className="text-stone-600">{row.taxRate}%対象</span>
            <span className="text-stone-900">
              {formatCurrency(row.subtotal)} / 税 {formatCurrency(row.tax)}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-stone-200 pt-2">
          <span className="font-medium text-stone-700">小計</span>
          <span className="font-medium text-stone-900">{formatCurrency(summary.subtotalAmount)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium text-stone-700">消費税</span>
          <span className="font-medium text-stone-900">{formatCurrency(summary.taxAmount)}</span>
        </div>
        <div className="flex items-center justify-between text-base">
          <span className="font-semibold text-stone-900">合計</span>
          <span className="font-semibold text-stone-900">{formatCurrency(summary.totalAmount)}</span>
        </div>
      </div>
    </div>
  )
}
