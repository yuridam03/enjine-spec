/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FileAttachment } from './FileAttachment'

describe('FileAttachment', () => {
  it('renders signed image URLs as image previews', () => {
    render(
      <FileAttachment
        url="https://example.supabase.co/storage/v1/object/sign/messages/chrm/message/photo.JPG?token=abc"
        isOwn={false}
      />
    )

    expect(screen.getByRole('img', { name: '添付画像' })).toHaveAttribute(
      'src',
      'https://example.supabase.co/storage/v1/object/sign/messages/chrm/message/photo.JPG?token=abc'
    )
  })

  it('falls back to a download-style link when the image fails to load', () => {
    render(
      <FileAttachment
        url="https://example.supabase.co/storage/v1/object/sign/messages/chrm/message/photo.png?token=abc"
        isOwn={true}
      />
    )

    fireEvent.error(screen.getByRole('img', { name: '添付画像' }))

    expect(screen.queryByRole('img', { name: '添付画像' })).toBeNull()
    expect(screen.getByRole('link', { name: '画像を開く' })).toHaveAttribute(
      'href',
      'https://example.supabase.co/storage/v1/object/sign/messages/chrm/message/photo.png?token=abc'
    )
  })

  it('renders non-image attachments as file links', () => {
    render(
      <FileAttachment
        url="https://example.supabase.co/storage/v1/object/sign/messages/chrm/message/spec.pdf?token=abc"
        isOwn={false}
      />
    )

    expect(screen.getByRole('link', { name: 'PDFファイル' })).toHaveAttribute(
      'href',
      'https://example.supabase.co/storage/v1/object/sign/messages/chrm/message/spec.pdf?token=abc'
    )
  })
})
