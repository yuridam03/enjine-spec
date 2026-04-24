import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mock setup ────────────────────────────────────────────────────────────

const mockUpload = vi.fn()
const mockRemove = vi.fn()
const mockCreateSignedUrls = vi.fn()

type MockResult = { data: unknown; error: unknown }
const queryResults: MockResult[] = []
let queryIndex = 0

function pushResult(data: unknown, error: unknown = null) {
  queryResults.push({ data, error })
}

function chainable(): Record<string, unknown> {
  const obj: Record<string, unknown> = {}
  const methods = ['select', 'eq', 'in', 'insert', 'update', 'neq', 'lte', 'order']
  for (const m of methods) {
    obj[m] = () => obj
  }
  obj.single = () => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null })
  }
  obj.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null }).then(resolve, reject)
  }
  return obj
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => chainable(),
    storage: {
      from: () => ({
        upload: mockUpload,
        remove: mockRemove,
        createSignedUrls: mockCreateSignedUrls,
      }),
    },
  }),
}))

import {
  uploadBadgeDocuments,
  getDocumentSignedUrls,
  deleteBadgeDocuments,
  cleanupOrphanDocuments,
} from './document-service'

beforeEach(() => {
  vi.clearAllMocks()
  queryResults.length = 0
  queryIndex = 0
})

// ── uploadBadgeDocuments ─────────────────────────────────────────────────

describe('uploadBadgeDocuments', () => {
  it('should return empty array for no files', async () => {
    const result = await uploadBadgeDocuments('bapp_test', [])
    expect(result).toEqual([])
  })

  it('should upload files and return paths', async () => {
    const file = new File(['test content'], 'test.pdf', { type: 'application/pdf' })
    mockUpload.mockResolvedValueOnce({ error: null })

    const result = await uploadBadgeDocuments('bapp_test', [file])

    expect(result).toHaveLength(1)
    expect(result[0]).toContain('bapp_test/')
    expect(result[0]).toContain('test.pdf')
    expect(mockUpload).toHaveBeenCalledTimes(1)
  })

  it('should throw on too many files', async () => {
    const files = Array.from({ length: 6 }, (_, i) =>
      new File(['x'], `file${i}.pdf`, { type: 'application/pdf' })
    )

    await expect(uploadBadgeDocuments('bapp_test', files)).rejects.toThrow('Maximum 5 documents')
  })

  it('should throw on file too large', async () => {
    const bigFile = new File([new ArrayBuffer(9 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' })

    await expect(uploadBadgeDocuments('bapp_test', [bigFile])).rejects.toThrow('exceeds maximum size')
  })

  it('should throw on invalid MIME type', async () => {
    const file = new File(['test'], 'test.txt', { type: 'text/plain' })

    await expect(uploadBadgeDocuments('bapp_test', [file])).rejects.toThrow('unsupported type')
  })

  it('should cleanup on upload error', async () => {
    const file1 = new File(['a'], 'a.pdf', { type: 'application/pdf' })
    const file2 = new File(['b'], 'b.pdf', { type: 'application/pdf' })

    mockUpload
      .mockResolvedValueOnce({ error: null }) // first file OK
      .mockResolvedValueOnce({ error: { message: 'storage error' } }) // second fails

    mockRemove.mockResolvedValueOnce({ data: [], error: null })

    await expect(uploadBadgeDocuments('bapp_test', [file1, file2])).rejects.toThrow('Failed to upload')
    expect(mockRemove).toHaveBeenCalled()
  })
})

// ── getDocumentSignedUrls ────────────────────────────────────────────────

describe('getDocumentSignedUrls', () => {
  it('should return empty array for no URLs', async () => {
    const result = await getDocumentSignedUrls([])
    expect(result).toEqual([])
  })

  it('should generate signed URLs and extract filenames', async () => {
    mockCreateSignedUrls.mockResolvedValueOnce({
      data: [
        { path: 'bapp_test/1234567890_report.pdf', signedUrl: 'https://example.com/signed' },
      ],
      error: null,
    })

    const result = await getDocumentSignedUrls(['bapp_test/1234567890_report.pdf'])

    expect(result).toHaveLength(1)
    expect(result[0].filename).toBe('report.pdf')
    expect(result[0].signedUrl).toBe('https://example.com/signed')
  })

  it('should throw on storage error', async () => {
    mockCreateSignedUrls.mockResolvedValueOnce({
      data: null,
      error: { message: 'bucket not found' },
    })

    await expect(
      getDocumentSignedUrls(['some/path'])
    ).rejects.toThrow('Failed to generate signed URLs')
  })
})

// ── deleteBadgeDocuments ─────────────────────────────────────────────────

describe('deleteBadgeDocuments', () => {
  it('should do nothing for empty array', async () => {
    await deleteBadgeDocuments([])
    expect(mockRemove).not.toHaveBeenCalled()
  })

  it('should call storage remove', async () => {
    mockRemove.mockResolvedValueOnce({ error: null })

    await deleteBadgeDocuments(['path/doc1.pdf', 'path/doc2.pdf'])

    expect(mockRemove).toHaveBeenCalledWith(['path/doc1.pdf', 'path/doc2.pdf'])
  })

  it('should not throw on storage error (graceful)', async () => {
    mockRemove.mockResolvedValueOnce({ error: { message: 'fail' } })

    await expect(deleteBadgeDocuments(['path/doc.pdf'])).resolves.toBeUndefined()
  })
})

// ── cleanupOrphanDocuments ───────────────────────────────────────────────

describe('cleanupOrphanDocuments', () => {
  it('should return zero counts when no orphans', async () => {
    pushResult([])

    const result = await cleanupOrphanDocuments()

    expect(result.deleted).toBe(0)
    expect(result.errors).toBe(0)
  })

  it('should delete orphan documents and clear DB', async () => {
    pushResult([
      { id: 'bapp_1', document_urls: ['path/a.pdf', 'path/b.pdf'] },
    ])

    mockRemove.mockResolvedValueOnce({ error: null })

    const result = await cleanupOrphanDocuments()

    expect(result.deleted).toBe(2)
    expect(mockRemove).toHaveBeenCalled()
  })
})
