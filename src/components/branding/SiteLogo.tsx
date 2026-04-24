import Image from 'next/image'

interface SiteLogoProps {
  className?: string
  priority?: boolean
  size?: 'header' | 'footer'
}

const SIZE_CLASSES: Record<NonNullable<SiteLogoProps['size']>, string> = {
  header: 'h-10 w-auto',
  footer: 'h-16 w-auto',
}

export function SiteLogo({ className = '', priority = false, size = 'header' }: SiteLogoProps) {
  return (
    <Image
      src="/brand/kensetsu-enjin-logo.webp"
      alt="建設円陣"
      width={195}
      height={161}
      priority={priority}
      className={`${SIZE_CLASSES[size]} ${className}`.trim()}
    />
  )
}
