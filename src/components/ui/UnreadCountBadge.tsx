'use client'

interface UnreadCountBadgeProps {
  count: number
  className?: string
  tone?: 'brand' | 'danger'
  hideFromAssistiveTech?: boolean
}

const TONE_CLASSES = {
  brand: 'bg-brand-primary text-white',
  danger: 'bg-red-500 text-white',
} as const

export function UnreadCountBadge({
  count,
  className = '',
  tone = 'brand',
  hideFromAssistiveTech = false,
}: UnreadCountBadgeProps) {
  if (count <= 0) return null

  return (
    <span
      aria-hidden={hideFromAssistiveTech}
      aria-label={hideFromAssistiveTech ? undefined : `未読${count}件`}
      className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold leading-none ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
