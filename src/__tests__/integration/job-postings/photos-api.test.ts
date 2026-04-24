import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock dependencies before importing route
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: vi.fn(),
}))

vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(),
}))

import { POST, DELETE } from '@/app/api/job-postings/[id]/photos/route'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest } from 'next/server'
import { CONTENT_LENGTH_SLACK_BYTES, MAX_FILE_SIZE } from '@/lib/supabase/storage'

const TEST_JOB_POSTING_ID = 'jpst_TEST000000000000000001'
const TEST_COMPANY_ID = 'cmp_TEST000000000000000001'

function makeJsonRequest(method: string, body?: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/job-postings/test/photos', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

function makeFormDataRequest(headers?: HeadersInit) {
  const file = new File(['test-image-data'], 'test.jpg', { type: 'image/jpeg' })
  const formData = new FormData()
  formData.append('file', file)

  // Create request with formData method mock to avoid Node.js FormData issues
  const req = new NextRequest('http://localhost/api/job-postings/test/photos', {
    method: 'POST',
    headers,
  })
  vi.spyOn(req, 'formData').mockResolvedValue(formData)
  return req
}

function makeFormDataRequestWithFile(fileName: string, mimeType: string, size?: number) {
  const content = size ? new ArrayBuffer(size) : new ArrayBuffer(100)
  const file = new File([content], fileName, { type: mimeType })
  const formData = new FormData()
  formData.append('file', file)

  const req = new NextRequest('http://localhost/api/job-postings/test/photos', {
    method: 'POST',
  })
  vi.spyOn(req, 'formData').mockResolvedValue(formData)
  return req
}

function mockSupabase(overrides: Record<string, unknown> = {}) {
  const upload = vi.fn().mockResolvedValue({ error: null })
  const remove = vi.fn().mockResolvedValue({ error: null })
  const storage = {
    from: vi.fn().mockReturnValue({
      upload,
      getPublicUrl: vi.fn().mockReturnValue({
        data: { publicUrl: 'https://storage.test/image.jpg' },
      }),
      remove,
    }),
  }
  const rpc = vi.fn().mockResolvedValue({
    data: ['https://storage.test/image.jpg'],
    error: null,
  })
  const from = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: TEST_JOB_POSTING_ID,
            company_id: TEST_COMPANY_ID,
            image_urls: [],
            status: 'draft',
            ...overrides,
          },
          error: null,
        }),
      }),
    }),
  })

  const client = { from, storage, rpc, upload, remove }
  ;(createAdminClient as ReturnType<typeof vi.fn>).mockReturnValue(client)
  return client
}

describe('POST /api/job-postings/[id]/photos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue(null)
    ;(getCurrentAdmin as ReturnType<typeof vi.fn>).mockResolvedValue(null)
  })

  it('returns 401 if not authenticated', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue(null)

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(401)
  })

  it('returns 403 if phone not verified', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: false,
      role: 'admin',
    })

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(403)
  })

  it('returns 403 if not same company', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: 'cmp_OTHER',
      phone_verified: true,
      role: 'admin',
    })
    mockSupabase()

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(403)
  })

  it('returns 400 if at image limit', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    mockSupabase({
      image_urls: Array.from({ length: 6 }, (_, i) => `https://storage.test/img${i}.jpg`),
    })

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('6')
  })

  it('returns 400 if invalid MIME type', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    mockSupabase()

    const req = makeFormDataRequestWithFile('test.gif', 'image/gif')
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('JPEG')
  })

  it('uploads successfully', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase()

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.imageUrls).toBeDefined()
    expect(json.imageUrl).toBe('https://storage.test/image.jpg')
    expect(client.rpc).toHaveBeenCalledWith('append_job_posting_image', expect.any(Object))
  })

  it('allows admin session fallback when no company user session exists', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue(null)
    ;(getCurrentAdmin as ReturnType<typeof vi.fn>).mockResolvedValue({
      admin_id: 'adm_proxy',
      admin_role: 'super_admin',
    })
    const client = mockSupabase()

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(201)
    expect(client.upload).toHaveBeenCalled()
  })

  it('returns 413 before parsing multipart when content-length exceeds the limit', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    mockSupabase()

    const req = makeFormDataRequest({
      'content-length': String(MAX_FILE_SIZE + CONTENT_LENGTH_SLACK_BYTES + 1),
    })
    const formDataSpy = vi.spyOn(req, 'formData')
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(413)
    await expect(res.json()).resolves.toEqual({
      error: 'File size must be 8MB or less',
    })
    expect(formDataSpy).not.toHaveBeenCalled()
  })

  it('uploads the File instance directly to storage', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase()

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(201)
    expect(client.upload).toHaveBeenCalled()
    expect(client.upload.mock.calls[0]?.[1]).toBeInstanceOf(File)
  })

  it('blocks image upload for published job postings', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase({ status: 'published' })

    const req = makeFormDataRequest()
    const res = await POST(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toMatchObject({
      errorCode: 'PUBLISHED_ASSET_EDIT_UNSUPPORTED',
    })
    expect(client.upload).not.toHaveBeenCalled()
    expect(client.rpc).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/job-postings/[id]/photos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue(null)
    ;(getCurrentAdmin as ReturnType<typeof vi.fn>).mockResolvedValue(null)
  })

  it('returns 401 if not authenticated', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue(null)

    const req = makeJsonRequest('DELETE', { url: 'https://storage.test/img.jpg' })
    const res = await DELETE(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(401)
  })

  it('deletes successfully', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase({
      image_urls: ['https://storage.test/img.jpg'],
    })
    client.rpc.mockResolvedValue({ data: [], error: null })

    const req = makeJsonRequest('DELETE', { url: 'https://storage.test/img.jpg' })
    const res = await DELETE(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(200)
    expect(client.rpc).toHaveBeenCalledWith('remove_job_posting_image', {
      p_id: TEST_JOB_POSTING_ID,
      p_url: 'https://storage.test/img.jpg',
    })
  })

  it('returns 400 if url not provided', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    mockSupabase()

    const req = makeJsonRequest('DELETE', {})
    const res = await DELETE(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(400)
  })

  it('blocks image delete for published job postings', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'user1',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase({
      status: 'published',
      image_urls: ['https://storage.test/img.jpg'],
    })

    const req = makeJsonRequest('DELETE', { url: 'https://storage.test/img.jpg' })
    const res = await DELETE(req, { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) })

    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toMatchObject({
      errorCode: 'PUBLISHED_ASSET_EDIT_UNSUPPORTED',
    })
    expect(client.rpc).not.toHaveBeenCalled()
    expect(client.remove).not.toHaveBeenCalled()
  })
})
