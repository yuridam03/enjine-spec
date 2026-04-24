/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { CONTENT_LENGTH_SLACK_BYTES, MAX_FILE_SIZE } from '@/lib/supabase/storage'

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: vi.fn(),
}))

vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(),
}))

import { DELETE, POST } from '@/app/api/projects/[id]/attachments/route'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'

const TEST_PROJECT_ID = 'prj_TEST000000000000000001'
const TEST_COMPANY_ID = 'cmp_TEST000000000000000001'

function makeProjectRequest(
  file = new File(['attachment-data'], 'spec.pdf', { type: 'application/pdf' }),
  headers?: HeadersInit,
) {
  const formData = new FormData()
  formData.append('file', file)

  const request = new NextRequest('http://localhost/api/projects/test/attachments', {
    method: 'POST',
    headers,
  })
  vi.spyOn(request, 'formData').mockResolvedValue(formData)
  return request
}

function mockSupabase(projectOverrides: Record<string, unknown> = {}) {
  const upload = vi.fn().mockResolvedValue({ error: null })
  const remove = vi.fn().mockResolvedValue({ error: null })
  const storage = {
    from: vi.fn().mockReturnValue({
      upload,
      remove,
      getPublicUrl: vi.fn().mockReturnValue({
        data: { publicUrl: 'https://storage.test/project/spec.pdf' },
      }),
    }),
  }

  const projectUpdateEq = vi.fn().mockResolvedValue({ error: null })
  const projectUpdate = vi.fn().mockReturnValue({ eq: projectUpdateEq })
  const from = vi.fn((table: string) => {
    if (table !== 'projects') {
      throw new Error(`Unexpected table: ${table}`)
    }
    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              company_id: TEST_COMPANY_ID,
              attachments: [],
              ...projectOverrides,
            },
            error: null,
          }),
        }),
      }),
      update: projectUpdate,
    }
  })

  const client = { from, storage, upload, remove, projectUpdateEq }
  ;(createAdminClient as ReturnType<typeof vi.fn>).mockReturnValue(client)
  return client
}

describe('POST /api/projects/[id]/attachments', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 413 before parsing multipart when content-length exceeds the limit', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'usr_project',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    mockSupabase()

    const request = makeProjectRequest(
      undefined,
      { 'content-length': String(MAX_FILE_SIZE + CONTENT_LENGTH_SLACK_BYTES + 1) },
    )
    const formDataSpy = vi.spyOn(request, 'formData')
    const response = await POST(request, { params: Promise.resolve({ id: TEST_PROJECT_ID }) })

    expect(response.status).toBe(413)
    await expect(response.json()).resolves.toEqual({
      error: 'File size must be 8MB or less',
    })
    expect(formDataSpy).not.toHaveBeenCalled()
  })

  it('uploads the File instance directly to storage', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'usr_project',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase()

    const response = await POST(makeProjectRequest(), {
      params: Promise.resolve({ id: TEST_PROJECT_ID }),
    })

    expect(response.status).toBe(201)
    expect(client.upload).toHaveBeenCalled()
    expect(client.upload.mock.calls[0]?.[1]).toBeInstanceOf(File)
  })

  it('allows admin session fallback when no company user session exists', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue(null)
    ;(getCurrentAdmin as ReturnType<typeof vi.fn>).mockResolvedValue({
      admin_id: 'adm_proxy',
      admin_role: 'super_admin',
    })
    const client = mockSupabase()

    const response = await POST(makeProjectRequest(), {
      params: Promise.resolve({ id: TEST_PROJECT_ID }),
    })

    expect(response.status).toBe(201)
    expect(client.upload).toHaveBeenCalled()
  })

  it('removes the uploaded object when metadata persistence fails', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'usr_project',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase()
    client.projectUpdateEq.mockResolvedValueOnce({ error: { message: 'update failed' } })

    const response = await POST(makeProjectRequest(), {
      params: Promise.resolve({ id: TEST_PROJECT_ID }),
    })

    expect(response.status).toBe(500)
    expect(client.remove).toHaveBeenCalledTimes(1)
  })

  it('blocks attachment upload for published projects', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'usr_project',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase({ status: 'published' })

    const response = await POST(makeProjectRequest(), {
      params: Promise.resolve({ id: TEST_PROJECT_ID }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'PUBLISHED_ASSET_EDIT_UNSUPPORTED',
    })
    expect(client.upload).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/projects/[id]/attachments', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('blocks attachment delete for published projects', async () => {
    ;(getCurrentUser as ReturnType<typeof vi.fn>).mockResolvedValue({
      user_id: 'usr_project',
      company_id: TEST_COMPANY_ID,
      phone_verified: true,
      role: 'admin',
    })
    const client = mockSupabase({
      status: 'published',
      attachments: [
        {
          kind: 'document',
          path: 'projects/test/spec.pdf',
          fileName: 'spec.pdf',
          contentType: 'application/pdf',
          size: 10,
          publicUrl: 'https://storage.test/project/spec.pdf',
        },
      ],
    })

    const request = new NextRequest('http://localhost/api/projects/test/attachments', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'projects/test/spec.pdf' }),
    })
    const response = await DELETE(request, {
      params: Promise.resolve({ id: TEST_PROJECT_ID }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'PUBLISHED_ASSET_EDIT_UNSUPPORTED',
    })
    expect(client.projectUpdateEq).not.toHaveBeenCalled()
    expect(client.remove).not.toHaveBeenCalled()
  })
})
