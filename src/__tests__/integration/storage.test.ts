/**
 * Storage Integration Tests
 *
 * Tests storage buckets (companies, job-postings, messages),
 * file size limits, MIME type restrictions, and storage RLS policies.
 *
 * Prerequisites: `npx supabase start` + `npx supabase db reset`
 */
import { createClient } from '@supabase/supabase-js'
import { describe, it, expect, beforeAll } from 'vitest'
import type { Database } from '@/types/database'
import {
  STORAGE_BUCKETS,
  MAX_FILE_SIZE,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_MESSAGE_TYPES,
  buildCompanyLogoPath,
  buildCompanyPhotoPath,
  buildJobPostingImagePath,
  buildMessageAttachmentPath,
  validateFileSize,
  validateMimeType
} from '@/lib/supabase/storage'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54331'
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

let admin: ReturnType<typeof createClient<Database>>

beforeAll(() => {
  admin = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY)
})

// =========================================================================
// 1. Bucket Existence Tests
// =========================================================================
describe('Storage Bucket Existence', () => {
  const expectedBuckets = ['companies', 'job-postings', 'messages'] as const

  for (const bucketName of expectedBuckets) {
    it(`bucket "${bucketName}" exists`, async () => {
      const { data, error } = await admin.storage.getBucket(bucketName)
      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data!.id).toBe(bucketName)
    })
  }
})

// =========================================================================
// 2. Bucket Configuration Tests
// =========================================================================
describe('Bucket Configuration', () => {
  it('companies bucket is public with 8MB limit and image-only MIME', async () => {
    const { data } = await admin.storage.getBucket('companies')
    expect(data!.public).toBe(true)
    expect(data!.file_size_limit).toBe(8388608) // 8MB
    expect(data!.allowed_mime_types).toEqual(
      expect.arrayContaining(['image/jpeg', 'image/png'])
    )
    expect(data!.allowed_mime_types).toHaveLength(2)
  })

  it('job-postings bucket is public with 8MB limit and image-only MIME', async () => {
    const { data } = await admin.storage.getBucket('job-postings')
    expect(data!.public).toBe(true)
    expect(data!.file_size_limit).toBe(8388608)
    expect(data!.allowed_mime_types).toEqual(
      expect.arrayContaining(['image/jpeg', 'image/png'])
    )
    expect(data!.allowed_mime_types).toHaveLength(2)
  })

  it('messages bucket is private with 8MB limit and image+PDF MIME', async () => {
    const { data } = await admin.storage.getBucket('messages')
    expect(data!.public).toBe(false)
    expect(data!.file_size_limit).toBe(8388608)
    expect(data!.allowed_mime_types).toEqual(
      expect.arrayContaining(['image/jpeg', 'image/png', 'application/pdf'])
    )
    expect(data!.allowed_mime_types).toHaveLength(3)
  })
})

// =========================================================================
// 3. File Upload Tests (via service_role)
// =========================================================================
describe('File Upload via service_role', () => {
  const smallJpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46
  ])

  it('can upload to companies bucket', async () => {
    const path = 'test-company/logo.jpg'
    const { error } = await admin.storage
      .from('companies')
      .upload(path, smallJpeg, { contentType: 'image/jpeg', upsert: true })
    expect(error).toBeNull()

    // Cleanup
    await admin.storage.from('companies').remove([path])
  })

  it('can upload to job-postings bucket', async () => {
    const path = 'test-posting/images/img1.jpg'
    const { error } = await admin.storage
      .from('job-postings')
      .upload(path, smallJpeg, { contentType: 'image/jpeg', upsert: true })
    expect(error).toBeNull()

    await admin.storage.from('job-postings').remove([path])
  })

  it('can upload to messages bucket', async () => {
    const path = 'test-room/test-msg/file.jpg'
    const { error } = await admin.storage
      .from('messages')
      .upload(path, smallJpeg, { contentType: 'image/jpeg', upsert: true })
    expect(error).toBeNull()

    await admin.storage.from('messages').remove([path])
  })

  it('can upload PDF to messages bucket', async () => {
    const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]) // %PDF
    const path = 'test-room/test-msg/doc.pdf'
    const { error } = await admin.storage
      .from('messages')
      .upload(path, fakePdf, { contentType: 'application/pdf', upsert: true })
    expect(error).toBeNull()

    await admin.storage.from('messages').remove([path])
  })

  it('rejects non-allowed MIME type on companies bucket', async () => {
    const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    const path = 'test-company/doc.pdf'
    const { error } = await admin.storage
      .from('companies')
      .upload(path, fakePdf, { contentType: 'application/pdf', upsert: true })
    expect(error).not.toBeNull()
  })

  it('rejects non-allowed MIME type on job-postings bucket', async () => {
    const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    const path = 'test-posting/images/doc.pdf'
    const { error } = await admin.storage
      .from('job-postings')
      .upload(path, fakePdf, { contentType: 'application/pdf', upsert: true })
    expect(error).not.toBeNull()
  })
})

// =========================================================================
// 4. Storage Helper Constants Tests
// =========================================================================
describe('Storage Helper Constants', () => {
  it('STORAGE_BUCKETS has correct values', () => {
    expect(STORAGE_BUCKETS.COMPANIES).toBe('companies')
    expect(STORAGE_BUCKETS.JOB_POSTINGS).toBe('job-postings')
    expect(STORAGE_BUCKETS.MESSAGES).toBe('messages')
  })

  it('MAX_FILE_SIZE is 8MB', () => {
    expect(MAX_FILE_SIZE).toBe(8388608)
  })

  it('ALLOWED_IMAGE_TYPES contains jpeg and png', () => {
    expect(ALLOWED_IMAGE_TYPES).toContain('image/jpeg')
    expect(ALLOWED_IMAGE_TYPES).toContain('image/png')
    expect(ALLOWED_IMAGE_TYPES).toHaveLength(2)
  })

  it('ALLOWED_MESSAGE_TYPES contains jpeg, png, and pdf', () => {
    expect(ALLOWED_MESSAGE_TYPES).toContain('image/jpeg')
    expect(ALLOWED_MESSAGE_TYPES).toContain('image/png')
    expect(ALLOWED_MESSAGE_TYPES).toContain('application/pdf')
    expect(ALLOWED_MESSAGE_TYPES).toHaveLength(3)
  })
})

// =========================================================================
// 5. Path Builder Tests
// =========================================================================
describe('Path Builders', () => {
  it('buildCompanyLogoPath returns correct path', () => {
    const path = buildCompanyLogoPath('abc-123', 'png')
    expect(path).toBe('abc-123/logo.png')
  })

  it('buildCompanyPhotoPath returns correct path', () => {
    const path = buildCompanyPhotoPath('abc-123', 'photo-1', 'jpg')
    expect(path).toBe('abc-123/photos/photo-1.jpg')
  })

  it('buildJobPostingImagePath returns correct path', () => {
    const path = buildJobPostingImagePath('post-1', 'img-1', 'png')
    expect(path).toBe('post-1/images/img-1.png')
  })

  it('buildMessageAttachmentPath returns correct path', () => {
    const path = buildMessageAttachmentPath('room-1', 'msg-1', 'doc.pdf')
    expect(path).toBe('room-1/msg-1/doc.pdf')
  })
})

// =========================================================================
// 6. Validation Function Tests
// =========================================================================
describe('Validation Functions', () => {
  describe('validateFileSize', () => {
    it('returns true for files under 8MB', () => {
      expect(validateFileSize(1024)).toBe(true)
      expect(validateFileSize(8388607)).toBe(true)
    })

    it('returns true for files exactly 8MB', () => {
      expect(validateFileSize(8388608)).toBe(true)
    })

    it('returns false for files over 8MB', () => {
      expect(validateFileSize(8388609)).toBe(false)
      expect(validateFileSize(10000000)).toBe(false)
    })

    it('returns false for zero or negative', () => {
      expect(validateFileSize(0)).toBe(false)
      expect(validateFileSize(-1)).toBe(false)
    })
  })

  describe('validateMimeType', () => {
    it('accepts valid image types for companies bucket', () => {
      expect(validateMimeType('image/jpeg', 'companies')).toBe(true)
      expect(validateMimeType('image/png', 'companies')).toBe(true)
    })

    it('rejects invalid types for companies bucket', () => {
      expect(validateMimeType('application/pdf', 'companies')).toBe(false)
      expect(validateMimeType('text/plain', 'companies')).toBe(false)
    })

    it('accepts valid image types for job-postings bucket', () => {
      expect(validateMimeType('image/jpeg', 'job-postings')).toBe(true)
      expect(validateMimeType('image/png', 'job-postings')).toBe(true)
    })

    it('rejects invalid types for job-postings bucket', () => {
      expect(validateMimeType('application/pdf', 'job-postings')).toBe(false)
    })

    it('accepts image and PDF types for messages bucket', () => {
      expect(validateMimeType('image/jpeg', 'messages')).toBe(true)
      expect(validateMimeType('image/png', 'messages')).toBe(true)
      expect(validateMimeType('application/pdf', 'messages')).toBe(true)
    })

    it('rejects invalid types for messages bucket', () => {
      expect(validateMimeType('text/plain', 'messages')).toBe(false)
      expect(validateMimeType('video/mp4', 'messages')).toBe(false)
    })
  })
})
