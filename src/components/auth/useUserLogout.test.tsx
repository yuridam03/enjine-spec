import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useUserLogout } from './useUserLogout'

const { mockPush, mockRefresh } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockRefresh: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

describe('useUserLogout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('logs out successfully and redirects to the login page', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true })

    const { result } = renderHook(() => useUserLogout())

    let didLogout = false
    await act(async () => {
      didLogout = await result.current.logout()
    })

    expect(didLogout).toBe(true)
    expect(mockFetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    expect(mockPush).toHaveBeenCalledWith('/auth/login')
    expect(mockRefresh).toHaveBeenCalled()
    expect(result.current.error).toBeNull()
    expect(result.current.isSubmitting).toBe(false)
  })

  it('stores an error message when logout fails', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false })

    const { result } = renderHook(() => useUserLogout())

    let didLogout = true
    await act(async () => {
      didLogout = await result.current.logout()
    })

    expect(didLogout).toBe(false)
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockRefresh).not.toHaveBeenCalled()
    expect(result.current.error).toBe(
      'ログアウトに失敗しました。時間をおいて再度お試しください。',
    )
  })

  it('ignores overlapping logout submissions', async () => {
    let resolveFetch: ((value: { ok: boolean }) => void) | undefined
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )

    const { result } = renderHook(() => useUserLogout())

    let firstLogout: Promise<boolean> | undefined
    await act(async () => {
      firstLogout = result.current.logout()
    })

    await waitFor(() => {
      expect(result.current.isSubmitting).toBe(true)
    })

    let secondResult = true
    await act(async () => {
      secondResult = await result.current.logout()
    })

    expect(secondResult).toBe(false)
    expect(mockFetch).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveFetch?.({ ok: true })
      await firstLogout
    })

    expect(result.current.isSubmitting).toBe(false)
  })
})

