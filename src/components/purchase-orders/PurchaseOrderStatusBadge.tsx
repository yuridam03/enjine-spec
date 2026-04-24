interface PurchaseOrderStatusBadgeProps {
  status: string
  audience?: PurchaseOrderAudience
}

export type PurchaseOrderAudience = 'ordering' | 'receiving'

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  draft: {
    label: '下書き',
    className: 'bg-stone-100 text-stone-700',
  },
  sent: {
    label: '送信済み',
    className: 'bg-brand-primary-light text-brand-primary',
  },
  approved: {
    label: '承認済み',
    className: 'bg-green-100 text-green-700',
  },
  rejected: {
    label: '差し戻し',
    className: 'bg-red-100 text-red-700',
  },
  completed: {
    label: '完了',
    className: 'bg-stone-900 text-white',
  },
  cancelled: {
    label: '取消',
    className: 'bg-stone-200 text-stone-600',
  },
}

export function getPurchaseOrderStatusLabel(
  status: string,
  audience: PurchaseOrderAudience = 'ordering'
) {
  if (status === 'sent' && audience === 'receiving') {
    return '受信済み'
  }

  return STATUS_CONFIG[status]?.label ?? status
}

export function PurchaseOrderStatusBadge({
  status,
  audience = 'ordering',
}: PurchaseOrderStatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-stone-100 text-stone-700',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${config.className}`}
    >
      {getPurchaseOrderStatusLabel(status, audience)}
    </span>
  )
}
