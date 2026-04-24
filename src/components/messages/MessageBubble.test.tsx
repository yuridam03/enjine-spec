/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MessageBubble } from './MessageBubble'
import type { MessageResponse } from '@/lib/messages/helpers'

vi.mock('next/image', () => ({
  default: ({
    alt,
    src,
    ...props
  }: {
    alt: string
    src: string
    [key: string]: unknown
  }) => <img alt={alt} src={src} {...props} />,
}))

const baseMessage: MessageResponse = {
  id: 'msg_1',
  chatRoomId: 'chrm_1',
  messageKind: 'user',
  senderUserId: 'usr_other',
  senderDisplayName: '田中太郎',
  senderAvatarUrl: null,
  senderCompanyId: 'cmp_1',
  senderCompanyName: 'エンジョイワークス',
  content: '',
  attachmentUrls: [],
  readByUserIds: [],
  createdAt: '2026-04-07T00:00:00.000Z',
}

describe('MessageBubble', () => {
  it('linkifies http and https URLs in message content', () => {
    render(
      <MessageBubble
        message={{
          ...baseMessage,
          content: '資料はこちら https://example.com/docs?foo=1 です',
        }}
        isOwn={false}
      />
    )

    const link = screen.getByRole('link', { name: 'https://example.com/docs?foo=1' })
    expect(link).toHaveAttribute('href', 'https://example.com/docs?foo=1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('does not linkify non-http schemes', () => {
    render(
      <MessageBubble
        message={{
          ...baseMessage,
          content: '危険: javascript:alert(1)',
        }}
        isOwn={false}
      />
    )

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('危険: javascript:alert(1)')).toBeInTheDocument()
  })

  it('keeps trailing punctuation outside the anchor', () => {
    render(
      <MessageBubble
        message={{
          ...baseMessage,
          content: '確認 https://example.com/docs).',
        }}
        isOwn={false}
      />
    )

    expect(screen.getByRole('link', { name: 'https://example.com/docs' })).toBeInTheDocument()
    expect(screen.getByText(').')).toBeInTheDocument()
  })

  it('renders system messages with centered system styling', () => {
    render(
      <MessageBubble
        message={{
          ...baseMessage,
          messageKind: 'system',
          content: '発注書 PO-0001 が承認されました',
        }}
        isOwn={false}
      />
    )

    expect(screen.getByText('システム')).toBeInTheDocument()
    expect(screen.getByText('発注書 PO-0001 が承認されました')).toBeInTheDocument()
    expect(screen.queryByText('田中太郎')).not.toBeInTheDocument()
    expect(screen.queryByText('(エンジョイワークス)')).not.toBeInTheDocument()
  })

  it('renders direct-open attachments for system messages', () => {
    render(
      <MessageBubble
        message={{
          ...baseMessage,
          messageKind: 'system',
          content: '発注書 PO-0001 が送信されました',
          attachmentUrls: ['/purchase-orders/po_TEST000000000000000001/download'],
        }}
        isOwn={false}
      />
    )

    const link = screen.getByRole('link', { name: 'PDFファイル' })
    expect(link).toHaveAttribute('href', '/purchase-orders/po_TEST000000000000000001/download')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})
