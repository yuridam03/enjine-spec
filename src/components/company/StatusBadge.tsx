interface StatusBadgeProps {
  status: string
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  provisional: {
    label: '仮登録',
    className: 'bg-yellow-100 text-yellow-800',
  },
  active: {
    label: '本登録',
    className: 'bg-green-100 text-green-800',
  },
  suspended: {
    label: '停止中',
    className: 'bg-red-100 text-red-800',
  },
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-stone-100 text-stone-800',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${config.className}`}
    >
      {config.label}
    </span>
  )
}
