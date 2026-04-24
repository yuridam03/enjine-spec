import type { AnchorHTMLAttributes } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChatRoomListItem } from './ChatRoomListItem'

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => (
    <a href={href} data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}))

describe('ChatRoomListItem', () => {
  it('disables prefetch for room detail links', () => {
    render(
      <ChatRoomListItem
        chatRoom={{
          id: 'room_1',
          projectId: 'prj_1',
          projectTitle: '新宿ビル改修',
          companyNames: ['円陣建設', '協力会社A'],
          lastMessage: {
            id: 'msg_1',
            senderDisplayName: '円陣建設',
            content: 'こんにちは',
            hasAttachment: false,
            createdAt: '2026-04-09T00:00:00.000Z',
          },
          unreadCount: 2,
        }}
      />
    )

    expect(screen.getByRole('link', { name: /新宿ビル改修/ })).toHaveAttribute(
      'data-prefetch',
      'false'
    )
  })
})
