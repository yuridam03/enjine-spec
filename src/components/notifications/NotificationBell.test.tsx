import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import NotificationBell from './NotificationBell'

type SubscribeStatus = 'CHANNEL_ERROR' | 'CLOSED' | 'SUBSCRIBED' | 'TIMED_OUT'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

const {
  mockPush,
  mockCreateClient,
  mockChannel,
  mockRealtimeChannel,
  mockRemoveChannel,
  mockFetch,
  mockSetInterval,
  runtimeState,
} = vi.hoisted(() => {
  const state: {
    insertHandler?: () => void
    updateHandler?: () => void
    subscribeHandler?: (status: SubscribeStatus) => void
  } = {}
  const runtime = { disableRealtime: false }

  const channel = {
    on: vi.fn().mockImplementation((_type, filter, handler) => {
      if (filter.event === 'INSERT') state.insertHandler = handler
      if (filter.event === 'UPDATE') state.updateHandler = handler
      return channel
    }),
    subscribe: vi.fn().mockImplementation((handler) => {
      state.subscribeHandler = handler
      return channel
    }),
    unsubscribe: vi.fn(),
  }

  const removeChannel = vi.fn().mockResolvedValue('ok')

  return {
    mockPush: vi.fn(),
    mockCreateClient: vi.fn(() => ({
      channel: vi.fn(() => channel),
      removeChannel,
    })),
    mockChannel: state,
    mockRealtimeChannel: channel,
    mockRemoveChannel: removeChannel,
    mockFetch: vi.fn(),
    mockSetInterval: vi.fn(() => 123 as unknown as ReturnType<typeof setInterval>),
    runtimeState: runtime,
  }
})

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: mockCreateClient,
}))

vi.mock('@/lib/config/runtime', () => ({
  isSupabaseRealtimeDisabled: () => runtimeState.disableRealtime,
}))

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('setInterval', mockSetInterval)
    vi.clearAllMocks()
    runtimeState.disableRealtime = false
    mockRemoveChannel.mockReset()
    mockRemoveChannel.mockResolvedValue('ok')
    mockChannel.insertHandler = undefined
    mockChannel.updateHandler = undefined
    mockChannel.subscribeHandler = undefined
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('ignores stale unread-count responses after a newer fetch wins', async () => {
    const first = deferred<{ ok: boolean; json: () => Promise<{ unreadCount: number }> }>()
    const second = deferred<{ ok: boolean; json: () => Promise<{ unreadCount: number }> }>()

    mockFetch
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)

    render(<NotificationBell userId="usr_1" />)

    await waitFor(() => expect(mockChannel.insertHandler).toBeTypeOf('function'))

    act(() => {
      mockChannel.insertHandler?.()
    })

    await act(async () => {
      second.resolve({
        ok: true,
        json: async () => ({ unreadCount: 2 }),
      })
      await Promise.resolve()
    })

    expect(
      screen.getByRole('button', { name: '通知 (2件の未読)' })
    ).toBeInTheDocument()

    await act(async () => {
      first.resolve({
        ok: true,
        json: async () => ({ unreadCount: 1 }),
      })
      await Promise.resolve()
    })

    expect(
      screen.getByRole('button', { name: '通知 (2件の未読)' })
    ).toBeInTheDocument()
  })

  it('starts only one polling fallback interval and removes the channel on cleanup', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ unreadCount: 0 }),
    })

    const { unmount } = render(<NotificationBell userId="usr_1" />)

    await waitFor(() => expect(mockChannel.subscribeHandler).toBeTypeOf('function'))
    const callCountBeforeClose = mockSetInterval.mock.calls.length

    act(() => {
      mockChannel.subscribeHandler?.('CLOSED')
      mockChannel.subscribeHandler?.('TIMED_OUT')
      mockChannel.subscribeHandler?.('CHANNEL_ERROR')
    })

    expect(mockSetInterval.mock.calls.length - callCountBeforeClose).toBe(1)

    unmount()

    expect(mockRemoveChannel).toHaveBeenCalledTimes(1)
    expect(mockRemoveChannel).toHaveBeenCalledWith(mockRealtimeChannel)
  })

  it('uses polling-only mode when realtime is disabled', async () => {
    runtimeState.disableRealtime = true
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ unreadCount: 0 }),
    })

    const { unmount } = render(<NotificationBell userId="usr_1" />)

    await waitFor(() => expect(mockSetInterval).toHaveBeenCalled())
    expect(mockCreateClient).not.toHaveBeenCalled()
    expect(mockChannel.subscribeHandler).toBeUndefined()

    unmount()

    expect(mockRemoveChannel).not.toHaveBeenCalled()
  })
})
