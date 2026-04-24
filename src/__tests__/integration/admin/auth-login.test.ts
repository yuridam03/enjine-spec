/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import bcryptjs from 'bcryptjs'

// Mock supabase admin client
const mockSelect = vi.fn()
const mockEq = vi.fn()
const mockSingle = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: mockFrom,
  })),
}))

// Mock rate limiter
vi.mock('@/lib/auth/rate-limit', () => ({
  checkRateLimit: vi.fn().mockReturnValue(true),
  getClientIp: vi.fn((request: Request) => request.headers.get('x-real-ip') ?? '127.0.0.1'),
}))

const ADMIN_SECRET = 'admin-test-secret-key-that-is-at-least-32-chars!'
const TEST_PASSWORD = 'admin123456'
const TEST_HASH = bcryptjs.hashSync(TEST_PASSWORD, 10)

describe('Admin Auth Login API', () => {
  beforeEach(async () => {
    vi.stubEnv('ADMIN_JWT_SECRET', ADMIN_SECRET)
    vi.resetModules()
    vi.clearAllMocks()

    // Reset rate limiter mock to allow requests
    const { checkRateLimit } = await import('@/lib/auth/rate-limit')
    vi.mocked(checkRateLimit).mockReturnValue(true)

    // Default chain: from -> select -> eq -> single
    mockFrom.mockReturnValue({ select: mockSelect })
    mockSelect.mockReturnValue({ eq: mockEq })
    mockEq.mockReturnValue({ single: mockSingle })
  })

  it('should return 200 and set cookie on valid login', async () => {
    mockSingle.mockResolvedValue({
      data: {
        id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        password_hash: TEST_HASH,
        display_name: '管理者テスト',
        role: 'super_admin',
        is_active: true,
      },
      error: null,
    })

    // Mock update for last_login_at
    mockFrom.mockImplementation((table: string) => {
      if (table === 'admin_users') {
        return {
          select: mockSelect,
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        }
      }
      return { select: mockSelect }
    })

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'admin@enjine.local', password: TEST_PASSWORD }),
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.admin.id).toBe('adm_SEED000000000000000001')
    expect(data.admin.email).toBe('admin@enjine.local')
    expect(data.admin.display_name).toBe('管理者テスト')
    expect(data.admin.role).toBe('super_admin')

    // Check cookie was set
    const setCookie = response.headers.get('set-cookie')
    expect(setCookie).toContain('enjine_admin_session')
  })

  it('should return 401 for wrong password with generic error', async () => {
    mockSingle.mockResolvedValue({
      data: {
        id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        password_hash: TEST_HASH,
        display_name: '管理者テスト',
        role: 'super_admin',
        is_active: true,
      },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'admin@enjine.local', password: 'wrongpassword' }),
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(401)
    expect(data.error).toBe('認証情報が正しくありません')
  })

  it('should return 401 for unknown email with same generic error', async () => {
    mockSingle.mockResolvedValue({
      data: null,
      error: { code: 'PGRST116', message: 'not found' },
    })

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'unknown@enjine.local', password: 'anything' }),
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(401)
    expect(data.error).toBe('認証情報が正しくありません')
  })

  it('should return 401 for inactive admin', async () => {
    mockSingle.mockResolvedValue({
      data: {
        id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        password_hash: TEST_HASH,
        display_name: '管理者テスト',
        role: 'super_admin',
        is_active: false,
      },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'admin@enjine.local', password: TEST_PASSWORD }),
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(401)
    expect(data.error).toBe('認証情報が正しくありません')
  })

  it('should return 429 when rate limited', async () => {
    const { checkRateLimit } = await import('@/lib/auth/rate-limit')
    vi.mocked(checkRateLimit).mockReturnValue(false)

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'admin@enjine.local', password: TEST_PASSWORD }),
    })

    const response = await POST(request)
    expect(response.status).toBe(429)
  })

  it('should derive the rate-limit key from the sanitized client IP helper', async () => {
    mockSingle.mockResolvedValue({
      data: null,
      error: { code: 'PGRST116', message: 'not found' },
    })

    const { checkRateLimit, getClientIp } = await import('@/lib/auth/rate-limit')
    vi.mocked(getClientIp).mockReturnValue('203.0.113.10')

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-real-ip': '203.0.113.10',
        'x-forwarded-for': '198.51.100.5, 203.0.113.10',
      },
      body: JSON.stringify({ email: 'unknown@enjine.local', password: TEST_PASSWORD }),
    })

    await POST(request)

    expect(getClientIp).toHaveBeenCalled()
    expect(checkRateLimit).toHaveBeenCalledWith('203.0.113.10', 5, 60000)
  })

  it('should return 400 for missing email or password', async () => {
    const { POST } = await import('@/app/api/admin/auth/login/route')

    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'admin@enjine.local' }),
    })

    const response = await POST(request)
    expect(response.status).toBe(400)
  })

  it('should normalize email to lowercase', async () => {
    mockSingle.mockResolvedValue({
      data: {
        id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        password_hash: TEST_HASH,
        display_name: '管理者テスト',
        role: 'super_admin',
        is_active: true,
      },
      error: null,
    })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'admin_users') {
        return {
          select: mockSelect,
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        }
      }
      return { select: mockSelect }
    })

    const { POST } = await import('@/app/api/admin/auth/login/route')
    const request = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ email: 'ADMIN@Enjine.Local', password: TEST_PASSWORD }),
    })

    const response = await POST(request)
    expect(response.status).toBe(200)
  })
})

describe('Admin Auth Logout API', () => {
  it('should clear admin session cookie', async () => {
    const { POST } = await import('@/app/api/admin/auth/logout/route')
    const response = await POST()

    expect(response.status).toBe(200)
    const setCookie = response.headers.get('set-cookie')
    expect(setCookie).toContain('enjine_admin_session')
    expect(setCookie).toContain('Max-Age=0')
  })
})

describe('Admin Auth Me API', () => {
  beforeEach(() => {
    vi.stubEnv('ADMIN_JWT_SECRET', ADMIN_SECRET)
    vi.resetModules()
  })

  it('should return 401 when no admin session', async () => {
    // Mock next/headers for getCurrentAdmin
    vi.doMock('next/headers', () => ({
      cookies: vi.fn().mockResolvedValue({
        get: vi.fn().mockReturnValue(undefined),
      }),
    }))

    const { GET } = await import('@/app/api/admin/auth/me/route')
    const response = await GET()
    expect(response.status).toBe(401)
  })

  it('should return admin info when authenticated', async () => {
    const { signAdminJWT } = await import('@/lib/auth/admin-jwt')
    const token = await signAdminJWT({
      admin_id: 'adm_SEED000000000000000001',
      email: 'admin@enjine.local',
      display_name: '管理者テスト',
      admin_role: 'super_admin',
    })

    vi.doMock('next/headers', () => ({
      cookies: vi.fn().mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: token }),
      }),
    }))

    const { GET } = await import('@/app/api/admin/auth/me/route')
    const response = await GET()
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.admin.admin_id).toBe('adm_SEED000000000000000001')
    expect(data.admin.email).toBe('admin@enjine.local')
    expect(data.admin.display_name).toBe('管理者テスト')
    expect(data.admin.admin_role).toBe('super_admin')
  })
})
