'use client'

interface UnreadBadgeProps {
  count: number
}

export function UnreadBadge({ count }: UnreadBadgeProps) {
  if (count <= 0) return null

  return (
    <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full bg-brand-primary text-white text-xs font-bold">
      {count > 99 ? '99+' : count}
    </span>
  )
}
