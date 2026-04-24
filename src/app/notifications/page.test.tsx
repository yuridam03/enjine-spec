/**
 * @vitest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import NotificationsPage from './page'

type FetchResponse = { ok: boolean; json: () => Promise<{ unreadCount?: number }> }

const mockFetch = vi.fn()

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

vi.mock('@/components/notifications/NotificationList', () => ({
  default: ({ unreadOnly }: { unreadOnly: boolean }) => <div>notification-list:{String(unreadOnly)}</div>,
}))

describe('NotificationsPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    vi.stubGlobal('fetch', mockFetch)
  })

  it('shows the unread-count badge on the unread tab and refreshes after notification-read', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ unreadCount: 5 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ unreadCount: 2 }),
      })

    render(<NotificationsPage />)

    await waitFor(() => expect(screen.getByText('5')).toBeInTheDocument())
    expect(mockFetch).toHaveBeenCalledWith('/api/notifications/unread-count')

    await act(async () => {
      window.dispatchEvent(new CustomEvent('notification-read'))
    })

    await waitFor(() => expect(screen.getByText('2')).toBeInTheDocument())
  })

  it('clears the unread-count badge after marking all notifications as read', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ unreadCount: 3 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({}),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ unreadCount: 0 }),
      })

    render(<NotificationsPage />)

    await waitFor(() => expect(screen.getByText('3')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'すべて既読にする' }))

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith('/api/notifications/read-all', { method: 'PATCH' })
    )
    await waitFor(() => expect(screen.queryByText('3')).not.toBeInTheDocument())
  })

  it('ignores stale unread-count responses after a newer refresh wins', async () => {
    const first = deferred<FetchResponse>()
    const second = deferred<FetchResponse>()

    mockFetch
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)

    render(<NotificationsPage />)

    await act(async () => {
      window.dispatchEvent(new CustomEvent('notification-read'))
    })

    await act(async () => {
      second.resolve({
        ok: true,
        json: async () => ({ unreadCount: 2 }),
      })
      await Promise.resolve()
    })

    expect(screen.getByText('2')).toBeInTheDocument()

    await act(async () => {
      first.resolve({
        ok: true,
        json: async () => ({ unreadCount: 5 }),
      })
      await Promise.resolve()
    })

    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.queryByText('5')).not.toBeInTheDocument()
  })
})
