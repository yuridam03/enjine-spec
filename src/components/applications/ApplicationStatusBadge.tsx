interface ApplicationStatusBadgeProps {
  status: string
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  pending: {
    label: '審査待ち',
    className: 'bg-brand-primary-light text-brand-primary',
  },
  approved: {
    label: '承認済み',
    className: 'bg-green-100 text-green-700',
  },
  rejected: {
    label: '見送り',
    className: 'bg-stone-100 text-stone-500',
  },
}

export function ApplicationStatusBadge({ status }: ApplicationStatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-stone-100 text-stone-700',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${config.className}`}
    >
      {config.label}
    </span>
  )
}
