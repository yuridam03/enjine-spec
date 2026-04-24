import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FallbackImage } from './FallbackImage'

vi.mock('next/image', () => ({
  default: ({
    fill: _fill,
    sizes: _sizes,
    unoptimized: _unoptimized,
    ...props
  }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  )
}))

describe('FallbackImage', () => {
  it('renders the fallback when src is missing', () => {
    render(
      <FallbackImage
        src={null}
        alt="会社ロゴ"
        width={48}
        height={48}
        fallback={<span>fallback</span>}
      />
    )

    expect(screen.getByText('fallback')).toBeInTheDocument()
  })

  it('renders the image while the source is valid', () => {
    render(
      <FallbackImage
        src="https://abc.supabase.co/storage/v1/object/public/companies/logo.jpg"
        alt="会社ロゴ"
        width={48}
        height={48}
        fallback={<span>fallback</span>}
      />
    )

    expect(screen.getByAltText('会社ロゴ')).toBeInTheDocument()
  })

  it('switches to fallback after an image load error', () => {
    render(
      <FallbackImage
        src="https://abc.supabase.co/storage/v1/object/public/companies/logo.jpg"
        alt="会社ロゴ"
        width={48}
        height={48}
        fallback={<span>fallback</span>}
      />
    )

    fireEvent.error(screen.getByAltText('会社ロゴ'))

    expect(screen.queryByAltText('会社ロゴ')).not.toBeInTheDocument()
    expect(screen.getByText('fallback')).toBeInTheDocument()
  })
})
