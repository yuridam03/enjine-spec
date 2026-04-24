import type { InvoiceStatus } from './types'

const STATUS_STYLES: Record<InvoiceStatus, { label: string; className: string }> = {
  draft: {
    label: '下書き',
    className: 'bg-stone-100 text-stone-700',
  },
  issued: {
    label: '発行済',
    className: 'bg-amber-100 text-amber-800',
  },
  payment_confirmed: {
    label: '入金確認済',
    className: 'bg-emerald-100 text-emerald-800',
  },
  cancelled: {
    label: '取消',
    className: 'bg-rose-100 text-rose-800',
  },
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const config = STATUS_STYLES[status]

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  )
}
