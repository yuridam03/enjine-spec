import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MessageThread } from './MessageThread'

const realtimeState = vi.hoisted(() => ({
  onNewMessage: null as null | ((payload: unknown) => void),
  pollingCallback: null as null | (() => void),
  pollingEnabled: false,
  disableRealtime: false,
  pageVisible: true,
}))

vi.mock('./MessageBubble', () => ({
  MessageBubble: ({ message }: { message: { id: string } }) => (
    <div data-testid="message-bubble">{message.id}</div>
  ),
}))

vi.mock('./MessageInput', () => ({
  MessageInput: () => <div data-testid="message-input" />,
}))

vi.mock('@/hooks/useRealtimeMessages', () => ({
  useRealtimeMessages: (_chatRoomId: string | null, onNewMessage: (payload: unknown) => void) => {
    realtimeState.onNewMessage = onNewMessage
  },
  useChatRoomPolling: (_intervalMs: number, onPoll: () => void, enabled: boolean = true) => {
    realtimeState.pollingEnabled = enabled
    realtimeState.pollingCallback = enabled ? onPoll : null
  },
  usePageVisibility: () => realtimeState.pageVisible,
}))

vi.mock('@/lib/config/runtime', () => ({
  isSupabaseRealtimeDisabled: () => realtimeState.disableRealtime,
}))

function jsonResponse(body: unknown) {
  return {
    ok: true,
    json: async () => body,
  }
}

describe('MessageThread', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    realtimeState.onNewMessage = null
    realtimeState.pollingCallback = null
    realtimeState.pollingEnabled = false
    realtimeState.disableRealtime = false
    realtimeState.pageVisible = true
    vi.stubGlobal('fetch', fetchMock)
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('alert', vi.fn())
  })

  it('polls for the latest message when realtime is disabled', async () => {
    realtimeState.disableRealtime = true
    const latestMessage = {
      id: 'msg-poll',
      chatRoomId: 'room-1',
      senderUserId: 'usr-2',
      senderDisplayName: 'Sender',
      senderAvatarUrl: null,
      senderCompanyId: 'cmp-2',
      senderCompanyName: 'Company',
      content: 'via polling',
      attachmentUrls: [],
      readByUserIds: [],
      createdAt: '2026-04-07T02:00:00.000Z',
    }

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)

      if (url.endsWith('/messages?')) {
        return Promise.resolve(jsonResponse({ messages: [], hasMore: false }))
      }

      if (url.includes('/messages?limit=1')) {
        return Promise.resolve(jsonResponse({ messages: [latestMessage], hasMore: false }))
      }

      if (url.endsWith('/messages/read') && init?.method === 'POST') {
        return Promise.resolve(jsonResponse({ ok: true }))
      }

      throw new Error(`Unexpected fetch: ${url}`)
    })

    render(<MessageThread chatRoomId="room-1" currentUserId="usr-1" />)

    await waitFor(() => expect(screen.getByTestId('message-input')).toBeInTheDocument())
    expect(realtimeState.pollingEnabled).toBe(true)

    await act(async () => {
      realtimeState.pollingCallback?.()
      await Promise.resolve()
    })

    await waitFor(() => expect(screen.getByText('msg-poll')).toBeInTheDocument())
    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).includes('/messages?limit=1'))
    ).toHaveLength(1)
  })

  it('disables polling when the page is hidden even if realtime is disabled', async () => {
    realtimeState.disableRealtime = true
    realtimeState.pageVisible = false

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.endsWith('/messages?')) {
        return Promise.resolve(jsonResponse({ messages: [], hasMore: false }))
      }

      throw new Error(`Unexpected fetch: ${url}`)
    })

    render(<MessageThread chatRoomId="room-1" currentUserId="usr-1" />)

    await waitFor(() => expect(screen.getByTestId('message-input')).toBeInTheDocument())
    expect(realtimeState.pollingEnabled).toBe(false)
    expect(realtimeState.pollingCallback).toBeNull()
  })

  it('dedupes overlapping realtime refetches', async () => {
    let resolveLatest:
      | ((value: { ok: boolean; json: () => Promise<{ messages: Array<Record<string, unknown>>; hasMore: boolean }> }) => void)
      | null = null

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)

      if (url.endsWith('/messages?')) {
        return Promise.resolve(jsonResponse({ messages: [], hasMore: false }))
      }

      if (url.includes('/messages?limit=1')) {
        return new Promise((resolve) => {
          resolveLatest = resolve
        })
      }

      if (url.endsWith('/messages/read') && init?.method === 'POST') {
        return Promise.resolve(jsonResponse({ ok: true }))
      }

      throw new Error(`Unexpected fetch: ${url}`)
    })

    render(<MessageThread chatRoomId="room-1" currentUserId="usr-1" />)

    await waitFor(() => expect(screen.getByTestId('message-input')).toBeInTheDocument())
    expect(realtimeState.onNewMessage).toBeTypeOf('function')

    act(() => {
      realtimeState.onNewMessage?.({})
      realtimeState.onNewMessage?.({})
    })

    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).includes('/messages?limit=1'))
    ).toHaveLength(1)

    await act(async () => {
      resolveLatest?.(
        jsonResponse({
          messages: [
            {
              id: 'msg-2',
              chatRoomId: 'room-1',
              senderUserId: 'usr-2',
              senderDisplayName: 'Sender',
              senderAvatarUrl: null,
              senderCompanyId: 'cmp-2',
              senderCompanyName: 'Company',
              content: 'hello',
              attachmentUrls: [],
              readByUserIds: [],
              createdAt: '2026-04-07T01:00:00.000Z',
            },
          ],
          hasMore: false,
        })
      )
      await Promise.resolve()
    })

    expect(screen.getByText('msg-2')).toBeInTheDocument()
  })

  it('dedupes mark-as-read requests for the same latest timestamp', async () => {
    const latestMessage = {
      id: 'msg-2',
      chatRoomId: 'room-1',
      senderUserId: 'usr-2',
      senderDisplayName: 'Sender',
      senderAvatarUrl: null,
      senderCompanyId: 'cmp-2',
      senderCompanyName: 'Company',
      content: 'hello',
      attachmentUrls: [],
      readByUserIds: [],
      createdAt: '2026-04-07T01:00:00.000Z',
    }

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)

      if (url.endsWith('/messages?')) {
        return Promise.resolve(jsonResponse({ messages: [], hasMore: false }))
      }

      if (url.includes('/messages?limit=1')) {
        return Promise.resolve(jsonResponse({ messages: [latestMessage], hasMore: false }))
      }

      if (url.endsWith('/messages/read') && init?.method === 'POST') {
        return Promise.resolve(jsonResponse({ ok: true }))
      }

      throw new Error(`Unexpected fetch: ${url}`)
    })

    render(<MessageThread chatRoomId="room-1" currentUserId="usr-1" />)

    await waitFor(() => expect(screen.getByTestId('message-input')).toBeInTheDocument())

    await act(async () => {
      realtimeState.onNewMessage?.({})
      await Promise.resolve()
    })

    await waitFor(() => expect(screen.getByText('msg-2')).toBeInTheDocument())
    await waitFor(() => {
      const readBodies = fetchMock.mock.calls
        .filter(([input, init]) => String(input).endsWith('/messages/read') && init?.method === 'POST')
        .map(([, init]) => JSON.parse(String(init?.body)).beforeTimestamp)

      expect(
        readBodies.filter((timestamp) => timestamp === '2026-04-07T01:00:00.000Z')
      ).toHaveLength(1)
    })

    await act(async () => {
      realtimeState.onNewMessage?.({})
      await Promise.resolve()
    })

    const readBodies = fetchMock.mock.calls
      .filter(([input, init]) => String(input).endsWith('/messages/read') && init?.method === 'POST')
      .map(([, init]) => JSON.parse(String(init?.body)).beforeTimestamp)

    expect(
      readBodies.filter((timestamp) => timestamp === '2026-04-07T01:00:00.000Z')
    ).toHaveLength(1)
  })

  it('ignores realtime events while hidden', async () => {
    realtimeState.pageVisible = false

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.endsWith('/messages?')) {
        return Promise.resolve(jsonResponse({ messages: [], hasMore: false }))
      }

      throw new Error(`Unexpected fetch: ${url}`)
    })

    render(<MessageThread chatRoomId="room-1" currentUserId="usr-1" />)

    await waitFor(() => expect(screen.getByTestId('message-input')).toBeInTheDocument())

    act(() => {
      realtimeState.onNewMessage?.({})
    })

    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).includes('/messages?limit=1'))
    ).toHaveLength(0)
  })
})
