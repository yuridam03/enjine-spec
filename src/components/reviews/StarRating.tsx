'use client'

import { useState } from 'react'

interface StarRatingProps {
  value: number
  onChange?: (value: number) => void
  size?: 'sm' | 'md' | 'lg'
  readonly?: boolean
}

const sizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
}

function StarIcon({ filled, className }: { filled: boolean; className: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 1.5}
      className={className}
      role="img"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"
      />
    </svg>
  )
}

export function StarRating({ value, onChange, size = 'md', readonly = false }: StarRatingProps) {
  const [hoverValue, setHoverValue] = useState(0)
  const isInteractive = !readonly && !!onChange
  const displayValue = isInteractive && hoverValue > 0 ? hoverValue : value
  const sizeClass = sizeClasses[size]

  return (
    <div
      className={`inline-flex items-center gap-0.5 ${isInteractive ? 'cursor-pointer' : 'cursor-default'}`}
      aria-label={`評価: ${value}/5`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= displayValue
        const colorClass = filled ? 'text-yellow-400' : 'text-stone-300'

        if (isInteractive) {
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              onMouseEnter={() => setHoverValue(star)}
              onMouseLeave={() => setHoverValue(0)}
              className={`${colorClass} transition-colors`}
              aria-label={`${star}つ星`}
            >
              <StarIcon filled={filled} className={sizeClass} />
            </button>
          )
        }

        return (
          <span key={star} className={colorClass}>
            <StarIcon filled={filled} className={sizeClass} />
          </span>
        )
      })}
    </div>
  )
}
