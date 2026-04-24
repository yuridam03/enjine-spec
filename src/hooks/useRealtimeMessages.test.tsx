import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { usePageVisibility, useRealtimeMessages } from './useRealtimeMessages'

type BroadcastPayload = {
  payload: {
    messageId: string
    chatRoomId: string
    createdAt: string
  }
}

const {
  mockCreateClient,
  mockRemoveChannel,
  channelFactoryState,
  runtimeState,
} = vi.hoisted(() => {
  const state: {
    channels: Array<{
      name: string
      handler?: (payload: BroadcastPayload) => void
      on: ReturnType<typeof vi.fn>
      subscribe: ReturnType<typeof vi.fn>
    }>
  } = { channels: [] }
  const runtime = { disableRealtime: false }

  const removeChannel = vi.fn().mockResolvedValue('ok')
  const createClient = vi.fn(() => ({
    channel: vi.fn((name: string) => {
      const channel = {
        name,
        handler: undefined as ((payload: BroadcastPayload) => void) | undefined,
        on: vi.fn().mockImplementation((_type, _filter, handler) => {
          channel.handler = handler
          return channel
        }),
        subscribe: vi.fn().mockReturnThis(),
      }
      state.channels.push(channel)
      return channel
    }),
    removeChannel,
  }))

  return {
    mockCreateClient: createClient,
    mockRemoveChannel: removeChannel,
    channelFactoryState: state,
    runtimeState: runtime,
  }
})

vi.mock('@/lib/supabase/client', () => ({
  createClient: mockCreateClient,
}))

vi.mock('@/lib/config/runtime', () => ({
  isSupabaseRealtimeDisabled: () => runtimeState.disableRealtime,
}))

describe('useRealtimeMessages', () => {
  beforeEach(() => {
    mockCreateClient.mockClear()
    mockRemoveChannel.mockReset()
    mockRemoveChannel.mockResolvedValue('ok')
    channelFactoryState.channels = []
    runtimeState.disableRealtime = false
  })

  it('skips channel subscription when realtime is disabled', () => {
    runtimeState.disableRealtime = true
    const onNewMessage = vi.fn()

    const { unmount } = renderHook(() => useRealtimeMessages('room-1', onNewMessage))

    expect(mockCreateClient).not.toHaveBeenCalled()
    expect(channelFactoryState.channels).toHaveLength(0)

    unmount()

    expect(mockRemoveChannel).not.toHaveBeenCalled()
  })

  it('does not create duplicate subscriptions when the room does not change', () => {
    const firstHandler = vi.fn()
    const secondHandler = vi.fn()

    const { rerender, unmount } = renderHook(
      ({ chatRoomId, onNewMessage }) => useRealtimeMessages(chatRoomId, onNewMessage),
      {
        initialProps: { chatRoomId: 'room-1', onNewMessage: firstHandler },
      }
    )

    expect(channelFactoryState.channels).toHaveLength(1)
    expect(channelFactoryState.channels[0]?.name).toBe('chat:room-1')

    rerender({ chatRoomId: 'room-1', onNewMessage: secondHandler })

    expect(channelFactoryState.channels).toHaveLength(1)
    channelFactoryState.channels[0]?.handler?.({
      payload: {
        messageId: 'msg-1',
        chatRoomId: 'room-1',
        createdAt: '2026-04-07T00:00:00.000Z',
      },
    })

    expect(firstHandler).not.toHaveBeenCalled()
    expect(secondHandler).toHaveBeenCalledWith({
      messageId: 'msg-1',
      chatRoomId: 'room-1',
      createdAt: '2026-04-07T00:00:00.000Z',
    })

    unmount()

    expect(mockRemoveChannel).toHaveBeenCalledTimes(1)
    expect(mockRemoveChannel).toHaveBeenCalledWith(channelFactoryState.channels[0])
  })

  it('cleans up the previous channel before subscribing to a new room', () => {
    const onNewMessage = vi.fn()

    const { rerender, unmount } = renderHook(
      ({ chatRoomId }) => useRealtimeMessages(chatRoomId, onNewMessage),
      { initialProps: { chatRoomId: 'room-1' } }
    )

    const firstChannel = channelFactoryState.channels[0]

    rerender({ chatRoomId: 'room-2' })

    expect(channelFactoryState.channels).toHaveLength(2)
    expect(channelFactoryState.channels[1]?.name).toBe('chat:room-2')
    expect(mockRemoveChannel).toHaveBeenCalledWith(firstChannel)

    unmount()

    expect(mockRemoveChannel).toHaveBeenCalledWith(channelFactoryState.channels[1])
  })
})

describe('usePageVisibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns false while the document is hidden and true again after visibilitychange', () => {
    const visibilitySpy = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('visible')

    const { result } = renderHook(() => usePageVisibility())

    expect(result.current).toBe(true)

    visibilitySpy.mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(result.current).toBe(false)

    visibilitySpy.mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(result.current).toBe(true)
  })
})
