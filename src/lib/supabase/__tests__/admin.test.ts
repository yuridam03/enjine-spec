/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}))

describe('createAdminClient', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key')
  })

  it('reuses one Supabase admin client within the same module instance', async () => {
    const client = { from: vi.fn() }
    createClientMock.mockReturnValue(client)

    const { createAdminClient } = await import('@/lib/supabase/admin')

    expect(createAdminClient()).toBe(client)
    expect(createAdminClient()).toBe(client)
    expect(createClientMock).toHaveBeenCalledTimes(1)
  })

  it('disables auth persistence and refresh on the service-role client', async () => {
    const client = { from: vi.fn() }
    createClientMock.mockReturnValue(client)

    const { createAdminClient } = await import('@/lib/supabase/admin')
    createAdminClient()

    expect(createClientMock).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'service-role-key',
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    )
  })

  it('creates a fresh singleton after the module cache is reset', async () => {
    const firstClient = { from: vi.fn() }
    createClientMock.mockReturnValueOnce(firstClient)

    let adminModule = await import('@/lib/supabase/admin')
    expect(adminModule.createAdminClient()).toBe(firstClient)

    vi.resetModules()

    const secondClient = { from: vi.fn() }
    createClientMock.mockReturnValueOnce(secondClient)

    adminModule = await import('@/lib/supabase/admin')
    expect(adminModule.createAdminClient()).toBe(secondClient)
    expect(secondClient).not.toBe(firstClient)
    expect(createClientMock).toHaveBeenCalledTimes(2)
  })
})
