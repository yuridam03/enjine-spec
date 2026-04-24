'use client'

interface BadgeProps {
  label: string
  variant?: 'default' | 'primary' | 'success' | 'warning'
}

const variantStyles: Record<string, string> = {
  default: 'bg-stone-100 text-stone-700',
  primary: 'bg-brand-primary-light text-brand-primary',
  success: 'bg-green-100 text-green-700',
  warning: 'bg-yellow-100 text-yellow-700',
}

export function Badge({ label, variant = 'default' }: BadgeProps) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${variantStyles[variant]}`}>
      {label}
    </span>
  )
}
