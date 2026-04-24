interface JobPostingStatusBadgeProps {
  status: string
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  draft: {
    label: '下書き',
    className: 'bg-stone-100 text-stone-700',
  },
  under_review: {
    label: '審査中',
    className: 'bg-yellow-100 text-yellow-700',
  },
  published: {
    label: '公開中',
    className: 'bg-green-100 text-green-700',
  },
  rejected: {
    label: '差し戻し',
    className: 'bg-red-100 text-red-700',
  },
  closed: {
    label: '掲載終了',
    className: 'bg-stone-100 text-stone-700',
  },
}

export function JobPostingStatusBadge({ status }: JobPostingStatusBadgeProps) {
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

export const JOB_POSTING_STATUS_LABELS: Record<string, string> = {
  draft: '下書き',
  under_review: '審査中',
  published: '公開中',
  rejected: '差し戻し',
  closed: '掲載終了',
}
