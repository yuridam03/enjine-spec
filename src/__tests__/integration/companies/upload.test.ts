/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { CONTENT_LENGTH_SLACK_BYTES, MAX_FILE_SIZE } from '@/lib/supabase/storage'

// --- Storage mock ---
const storageMock = {
  uploadCalls: [] as { path: string; data: unknown; options: unknown }[],
  removeCalls: [] as string[][],
  uploadResult: { error: null as unknown },
  publicUrl: 'https://abc.supabase.co/storage/v1/object/public/companies/test-path',
  from: vi.fn(() => ({
    upload: vi.fn(async (path: string, data: unknown, options: unknown) => {
      storageMock.uploadCalls.push({ path, data, options })
      return storageMock.uploadResult
    }),
    remove: vi.fn(async (paths: string[]) => {
      storageMock.removeCalls.push(paths)
      return { error: null }
    }),
    getPublicUrl: vi.fn((path: string) => ({
      data: { publicUrl: `https://abc.supabase.co/storage/v1/object/public/companies/${path}` },
    })),
  })),
  reset() {
    storageMock.uploadCalls = []
    storageMock.removeCalls = []
    storageMock.uploadResult = { error: null }
    storageMock.from.mockClear()
  },
}

// --- Supabase mock with storage ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0
  let rpcResults: { data: unknown; error: unknown }[] = []
  let rpcIndex = 0

  function nextResult() {
    const r = results[resultIndex] ?? { data: null, error: null }
    resultIndex++
    return r
  }

  const chainMethods = [
    'select', 'insert', 'update', 'delete', 'eq', 'neq', 'is',
    'gt', 'limit', 'order',
  ] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}
    for (const m of chainMethods) {
      chain[m] = (...args: unknown[]) => {
        calls.push({ table, method: m, args })
        return chain
      }
    }
    chain.single = async () => nextResult()
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (v: unknown) => void) => resolve(nextResult())
    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))
  const rpc = vi.fn(async (_name: string, params: unknown) => {
    const r = rpcResults[rpcIndex] ?? { data: null, error: null }
    rpcIndex++
    return { ...r, _params: params }
  })

  return {
    from,
    rpc,
    storage: storageMock,
    calls,
    setResults(r: { data: unknown; error: unknown }[]) {
      results = r
      resultIndex = 0
    },
    setRpcResults(r: { data: unknown; error: unknown }[]) {
      rpcResults = r
      rpcIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      rpcResults = []
      rpcIndex = 0
      from.mockClear()
      rpc.mockClear()
      storageMock.reset()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
    storage: { from: supabaseMock.storage.from },
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

vi.mock('@/lib/auth/jwt', () => ({
  signJWT: vi.fn().mockResolvedValue('mock-jwt-token'),
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'

const adminUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const memberUser = {
  ...adminUser,
  role: 'member' as const,
}

// --- Helpers ---
function createFileFormData(
  filename: string,
  type: string,
  sizeBytes: number
): FormData {
  const buffer = new ArrayBuffer(sizeBytes)
  const file = new File([buffer], filename, { type })
  const formData = new FormData()
  formData.append('file', file)
  return formData
}

function createLogoPostRequest(companyId: string, formData: FormData) {
  return new NextRequest(
    `http://localhost:3000/api/companies/${companyId}/logo`,
    { method: 'POST', body: formData }
  )
}

function createLogoDeleteRequest(companyId: string) {
  return new NextRequest(
    `http://localhost:3000/api/companies/${companyId}/logo`,
    { method: 'DELETE' }
  )
}

function createPhotoPostRequest(companyId: string, formData: FormData) {
  return new NextRequest(
    `http://localhost:3000/api/companies/${companyId}/photos`,
    { method: 'POST', body: formData }
  )
}

function createPhotoGuardRequest(companyId: string, contentLength: string) {
  const request = new NextRequest(
    `http://localhost:3000/api/companies/${companyId}/photos`,
    {
      method: 'POST',
      headers: { 'content-length': contentLength },
    }
  )
  const formDataSpy = vi.spyOn(request, 'formData').mockResolvedValue(
    createFileFormData('photo.jpg', 'image/jpeg', 1024)
  )
  return { request, formDataSpy }
}

function createPhotoDeleteRequest(companyId: string, photoId: string) {
  return new NextRequest(
    `http://localhost:3000/api/companies/${companyId}/photos/${photoId}`,
    { method: 'DELETE' }
  )
}

// ======================================================================
// Logo Upload API Tests
// ======================================================================

describe('POST /api/companies/[id]/logo', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('uploads logo successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    // First query: get current logo_url
    supabaseMock.setResults([
      { data: { logo_url: null }, error: null },
      // Second query: update logo_url
      { data: null, error: null },
    ])

    const formData = createFileFormData('logo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.logoUrl).toContain('logo.')
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const formData = createFileFormData('logo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for member role', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    const formData = createFileFormData('logo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 403 for other company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const formData = createFileFormData('logo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(OTHER_COMPANY_ID, formData),
      { params: Promise.resolve({ id: OTHER_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 400 for file too large', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const formData = createFileFormData('logo.jpg', 'image/jpeg', 9_000_000) // > 8MB
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('8MB')
  })

  it('returns 400 for invalid MIME type', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const formData = createFileFormData('logo.gif', 'image/gif', 1024)
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('JPEG')
  })

  it('returns 400 when no file provided', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const formData = new FormData()
    const { POST } = await import('@/app/api/companies/[id]/logo/route')
    const response = await POST(
      createLogoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
  })
})

describe('DELETE /api/companies/[id]/logo', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('deletes logo successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      {
        data: {
          logo_url:
            'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/logo.jpg',
        },
        error: null,
      },
      { data: null, error: null },
    ])

    const { DELETE } = await import('@/app/api/companies/[id]/logo/route')
    const response = await DELETE(
      createLogoDeleteRequest(TEST_COMPANY_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.logoUrl).toBeNull()
  })

  it('returns 404 when no logo exists', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([{ data: { logo_url: null }, error: null }])

    const { DELETE } = await import('@/app/api/companies/[id]/logo/route')
    const response = await DELETE(
      createLogoDeleteRequest(TEST_COMPANY_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { DELETE } = await import('@/app/api/companies/[id]/logo/route')
    const response = await DELETE(
      createLogoDeleteRequest(TEST_COMPANY_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for member role', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    const { DELETE } = await import('@/app/api/companies/[id]/logo/route')
    const response = await DELETE(
      createLogoDeleteRequest(TEST_COMPANY_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })
})

// ======================================================================
// Photo Upload API Tests
// ======================================================================

describe('POST /api/companies/[id]/photos', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('uploads photo successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: { photo_urls: [] }, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: ['https://abc.supabase.co/storage/v1/object/public/companies/new-photo.jpg'], error: null },
    ])

    const formData = createFileFormData('photo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(
      createPhotoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.photoUrl).toBeDefined()
    expect(data.photoUrls).toBeDefined()
  })

  it('returns 400 when at 10 photo limit', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      {
        data: {
          photo_urls: Array(10).fill('https://example.com/photo.jpg'),
        },
        error: null,
      },
    ])

    const formData = createFileFormData('photo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(
      createPhotoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('10')
  })

  it('returns 413 before parsing multipart when content-length exceeds the limit', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([{ data: { photo_urls: [] }, error: null }])

    const { request, formDataSpy } = createPhotoGuardRequest(
      TEST_COMPANY_ID,
      String(MAX_FILE_SIZE + CONTENT_LENGTH_SLACK_BYTES + 1)
    )
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(request, {
      params: Promise.resolve({ id: TEST_COMPANY_ID }),
    })

    expect(response.status).toBe(413)
    await expect(response.json()).resolves.toEqual({
      error: 'File size must be 8MB or less',
    })
    expect(formDataSpy).not.toHaveBeenCalled()
  })

  it('returns 400 for invalid MIME type', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: { photo_urls: [] }, error: null },
    ])

    const formData = createFileFormData('photo.gif', 'image/gif', 1024)
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(
      createPhotoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
  })

  it('uploads the File instance directly to storage', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([{ data: { photo_urls: [] }, error: null }])
    supabaseMock.setRpcResults([
      { data: ['https://abc.supabase.co/storage/v1/object/public/companies/new-photo.jpg'], error: null },
    ])

    const formData = createFileFormData('photo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(createPhotoPostRequest(TEST_COMPANY_ID, formData), {
      params: Promise.resolve({ id: TEST_COMPANY_ID }),
    })

    expect(response.status).toBe(201)
    expect(storageMock.uploadCalls[0]?.data).toBeInstanceOf(File)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const formData = createFileFormData('photo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(
      createPhotoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for member role', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    const formData = createFileFormData('photo.jpg', 'image/jpeg', 1024)
    const { POST } = await import('@/app/api/companies/[id]/photos/route')
    const response = await POST(
      createPhotoPostRequest(TEST_COMPANY_ID, formData),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('DELETE /api/companies/[id]/photos/[photoId]', () => {
  const TEST_PHOTO_ID = 'pht_SEED000000000000000001'
  const testPhotoUrl = `https://abc.supabase.co/storage/v1/object/public/companies/${TEST_COMPANY_ID}/photos/${TEST_PHOTO_ID}.jpg`

  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('deletes photo successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: { photo_urls: [testPhotoUrl] }, error: null },
    ])
    supabaseMock.setRpcResults([{ data: [], error: null }])

    const { DELETE } = await import(
      '@/app/api/companies/[id]/photos/[photoId]/route'
    )
    const response = await DELETE(
      createPhotoDeleteRequest(TEST_COMPANY_ID, TEST_PHOTO_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, photoId: TEST_PHOTO_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.photoUrls).toEqual([])
  })

  it('returns 404 when photo not found', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: { photo_urls: [] }, error: null },
    ])

    const { DELETE } = await import(
      '@/app/api/companies/[id]/photos/[photoId]/route'
    )
    const response = await DELETE(
      createPhotoDeleteRequest(TEST_COMPANY_ID, 'nonexistent-id'),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, photoId: 'nonexistent-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { DELETE } = await import(
      '@/app/api/companies/[id]/photos/[photoId]/route'
    )
    const response = await DELETE(
      createPhotoDeleteRequest(TEST_COMPANY_ID, TEST_PHOTO_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, photoId: TEST_PHOTO_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for member role', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    const { DELETE } = await import(
      '@/app/api/companies/[id]/photos/[photoId]/route'
    )
    const response = await DELETE(
      createPhotoDeleteRequest(TEST_COMPANY_ID, TEST_PHOTO_ID),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, photoId: TEST_PHOTO_ID }) }
    )

    expect(response.status).toBe(403)
  })
})
