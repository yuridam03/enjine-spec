'use client'

import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pollingState = vi.hoisted(() => ({
  enabled: false,
  visible: true,
}))

vi.mock('@/components/messages/ChatRoomList', () => ({
  ChatRoomList: ({ chatRooms }: { chatRooms: Array<{ id: string; projectTitle: string }> }) => (
    <div>
      {chatRooms.map((chatRoom) => (
        <div key={chatRoom.id}>{chatRoom.projectTitle}</div>
      ))}
    </div>
  ),
}))

vi.mock('@/hooks/useRealtimeMessages', () => ({
  useChatRoomPolling: (_intervalMs: number, _onPoll: () => void, enabled: boolean = true) => {
    pollingState.enabled = enabled
  },
  usePageVisibility: () => pollingState.visible,
}))

const fetchMock = vi.fn()
global.fetch = fetchMock

import MessagesPage from './page'

describe('MessagesPage', () => {
  beforeEach(() => {
    pollingState.enabled = false
    pollingState.visible = true
    fetchMock.mockReset()
  })

  it('disables polling when the page is hidden', async () => {
    pollingState.visible = false

    render(<MessagesPage />)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(pollingState.enabled).toBe(false)
  })

  it('fetches chat rooms and enables polling when the page is visible', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        chatRooms: [{ id: 'room_1', projectTitle: '新宿ビル改修' }],
      }),
    })

    render(<MessagesPage />)

    await waitFor(() => {
      expect(screen.getByText('新宿ビル改修')).toBeInTheDocument()
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/chat-rooms')
    expect(pollingState.enabled).toBe(true)
  })
})
