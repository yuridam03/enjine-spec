interface BadgeCheckIconProps {
  color: string
  expired?: boolean
  size?: number
}

export function BadgeCheckIcon({ color, expired, size = 14 }: BadgeCheckIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="6" fill={color} opacity="0.2" />
      {expired ? (
        <path
          d="M7 4v3.5M7 9.5v.5"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M4.5 7l2 2 3-3.5"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
