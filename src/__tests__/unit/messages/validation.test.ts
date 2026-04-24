/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  validateSendMessageInput,
  validateMarkAsReadInput,
  validateAddParticipantInput,
  validateMessageQueryParams,
  sanitizeFileName,
  validateFileMagicBytes,
} from '@/lib/messages/validation'

describe('validateSendMessageInput', () => {
  it('passes with valid text-only input', () => {
    const result = validateSendMessageInput({ content: 'Hello' }, false)
    expect(result).toEqual({ content: 'Hello' })
  })

  it('returns error when both content and attachments are empty', () => {
    const result = validateSendMessageInput({ content: '' }, false)
    expect(result).toEqual({ error: 'Message content or attachments required' })
  })

  it('allows empty content when attachments are present', () => {
    const result = validateSendMessageInput({ content: '' }, true)
    expect(result).toEqual({ content: '' })
  })

  it('returns error when content exceeds 5000 chars', () => {
    const content = 'a'.repeat(5001)
    const result = validateSendMessageInput({ content }, false)
    expect(result).toEqual({ error: 'Content must not exceed 5000 characters' })
  })

  it('returns error when body is null', () => {
    const result = validateSendMessageInput(null, false)
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('trims content whitespace', () => {
    const result = validateSendMessageInput({ content: '  hello  ' }, false)
    expect(result).toEqual({ content: 'hello' })
  })

  it('defaults missing content to empty string with attachments', () => {
    const result = validateSendMessageInput({}, true)
    expect(result).toEqual({ content: '' })
  })
})

describe('validateMarkAsReadInput', () => {
  it('passes with valid ISO timestamp', () => {
    const ts = '2026-03-13T10:00:00.000Z'
    const result = validateMarkAsReadInput({ beforeTimestamp: ts })
    expect(result).toEqual({ beforeTimestamp: ts })
  })

  it('returns error when beforeTimestamp is missing', () => {
    const result = validateMarkAsReadInput({})
    expect(result).toEqual({ error: 'beforeTimestamp is required' })
  })

  it('returns error when beforeTimestamp is invalid date', () => {
    const result = validateMarkAsReadInput({ beforeTimestamp: 'not-a-date' })
    expect(result).toEqual({ error: 'beforeTimestamp must be a valid ISO 8601 date' })
  })

  it('returns error when body is null', () => {
    const result = validateMarkAsReadInput(null)
    expect(result).toEqual({ error: 'Request body is required' })
  })
})

describe('validateAddParticipantInput', () => {
  const validUserId = 'usr_ABCDEFGHIJKLMNOPQRSTUv'

  it('passes with valid userId', () => {
    const result = validateAddParticipantInput({ userId: validUserId })
    expect(result).toEqual({ userId: validUserId })
  })

  it('returns error when userId is missing', () => {
    const result = validateAddParticipantInput({})
    expect(result).toEqual({ error: 'userId is required' })
  })

  it('returns error when userId is invalid prefixed ID', () => {
    const result = validateAddParticipantInput({ userId: 'invalid' })
    expect(result).toEqual({ error: 'userId must be a valid user ID' })
  })

  it('returns error when userId has wrong prefix', () => {
    const result = validateAddParticipantInput({ userId: 'prj_ABCDEFGHIJKLMNOPQRSTUv' })
    expect(result).toEqual({ error: 'userId must be a valid user ID' })
  })
})

describe('validateMessageQueryParams', () => {
  it('returns defaults when no params provided', () => {
    const params = new URLSearchParams()
    const result = validateMessageQueryParams(params)
    expect(result).toEqual({ limit: 30 })
  })

  it('parses valid before_timestamp and before_id', () => {
    const params = new URLSearchParams({
      before_timestamp: '2026-03-13T10:00:00.000Z',
      before_id: 'msg_ABCDEFGHIJKLMNOPQRSTUv',
      limit: '50',
    })
    const result = validateMessageQueryParams(params)
    expect(result).toEqual({
      beforeTimestamp: '2026-03-13T10:00:00.000Z',
      beforeId: 'msg_ABCDEFGHIJKLMNOPQRSTUv',
      limit: 50,
    })
  })

  it('clamps limit to 100', () => {
    const params = new URLSearchParams({ limit: '200' })
    const result = validateMessageQueryParams(params)
    expect(result).toEqual({ limit: 100 })
  })

  it('returns error when limit is invalid', () => {
    const params = new URLSearchParams({ limit: 'abc' })
    const result = validateMessageQueryParams(params)
    expect(result).toEqual({ error: 'limit must be a positive integer' })
  })

  it('returns error when before_timestamp is provided without before_id', () => {
    const params = new URLSearchParams({ before_timestamp: '2026-03-13T10:00:00.000Z' })
    const result = validateMessageQueryParams(params)
    expect(result).toEqual({ error: 'before_timestamp and before_id must be provided together' })
  })
})

describe('sanitizeFileName', () => {
  it('removes path traversal characters', () => {
    expect(sanitizeFileName('../../../etc/passwd')).not.toContain('..')
  })

  it('removes control characters', () => {
    expect(sanitizeFileName('file\x00name.jpg')).not.toContain('\x00')
  })

  it('preserves extension', () => {
    const result = sanitizeFileName('photo.jpg')
    expect(result).toMatch(/\.jpg$/)
  })

  it('returns UUID-based filename', () => {
    const result = sanitizeFileName('my photo (1).jpg')
    expect(result).toMatch(/^[A-Za-z0-9_-]+\.jpg$/)
  })
})

describe('validateFileMagicBytes', () => {
  it('validates JPEG magic bytes', () => {
    const buffer = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0])
    expect(validateFileMagicBytes(buffer, 'image/jpeg')).toBe(true)
  })

  it('validates PNG magic bytes', () => {
    const buffer = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
    expect(validateFileMagicBytes(buffer, 'image/png')).toBe(true)
  })

  it('validates PDF magic bytes', () => {
    const buffer = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D]) // %PDF-
    expect(validateFileMagicBytes(buffer, 'application/pdf')).toBe(true)
  })

  it('rejects mismatched magic bytes', () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
    expect(validateFileMagicBytes(pngBytes, 'image/jpeg')).toBe(false)
  })

  it('rejects unknown MIME type', () => {
    const buffer = new Uint8Array([0, 0, 0, 0])
    expect(validateFileMagicBytes(buffer, 'text/plain')).toBe(false)
  })
})
