import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockCreateBrowserClient } = vi.hoisted(() => ({
  mockCreateBrowserClient: vi.fn(),
}))

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: mockCreateBrowserClient,
}))

describe('createClient', () => {
  beforeEach(() => {
    vi.resetModules()
    mockCreateBrowserClient.mockReset()
    delete (globalThis as typeof globalThis & {
      __enjineSupabaseBrowserClient__?: unknown
    }).__enjineSupabaseBrowserClient__
  })

  it('reuses the browser client within the same tab', async () => {
    const client = { channel: vi.fn(), removeChannel: vi.fn() }
    mockCreateBrowserClient.mockReturnValue(client)

    const { createClient } = await import('./client')

    const first = createClient()
    const second = createClient()

    expect(first).toBe(client)
    expect(second).toBe(client)
    expect(mockCreateBrowserClient).toHaveBeenCalledTimes(1)
  })

  it('keeps the cached browser client across module reloads', async () => {
    const client = { channel: vi.fn(), removeChannel: vi.fn() }
    mockCreateBrowserClient.mockReturnValue(client)

    const firstModule = await import('./client')
    const first = firstModule.createClient()

    vi.resetModules()

    const secondModule = await import('./client')
    const second = secondModule.createClient()

    expect(first).toBe(client)
    expect(second).toBe(client)
    expect(mockCreateBrowserClient).toHaveBeenCalledTimes(1)
  })
})
