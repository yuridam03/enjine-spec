'use client'

import { useState, type SyntheticEvent, type ReactNode } from 'react'
import Image, { type ImageProps } from 'next/image'

interface FallbackImageProps extends Omit<ImageProps, 'src'> {
  src: ImageProps['src'] | null | undefined
  fallback: ReactNode
}

export function FallbackImage({ src, alt, fallback, onError, ...props }: FallbackImageProps) {
  const [failedSrc, setFailedSrc] = useState<FallbackImageProps['src']>(null)

  if (!src || failedSrc === src) {
    return <>{fallback}</>
  }

  const handleError = (event: SyntheticEvent<HTMLImageElement, Event>) => {
    setFailedSrc(src)
    onError?.(event)
  }

  return <Image {...props} src={src} alt={alt} onError={handleError} />
}
