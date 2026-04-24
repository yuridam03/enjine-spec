import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'
import { customAlphabet } from 'nanoid'

const generateFileId = customAlphabet('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', 16)

// ── Send message input ────────────────────────────────────────────────

export interface SendMessageInput {
  content: string
}

export function validateSendMessageInput(
  body: unknown,
  hasAttachments: boolean
): SendMessageInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const { content: rawContent } = body as Record<string, unknown>
  const content = typeof rawContent === 'string' ? rawContent.trim() : ''

  if (content.length > 5000) {
    return { error: 'Content must not exceed 5000 characters' }
  }

  if (!content && !hasAttachments) {
    return { error: 'Message content or attachments required' }
  }

  return { content }
}

// ── Mark as read input ────────────────────────────────────────────────

export interface MarkAsReadInput {
  beforeTimestamp: string
}

export function validateMarkAsReadInput(
  body: unknown
): MarkAsReadInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const { beforeTimestamp } = body as Record<string, unknown>

  if (!beforeTimestamp || typeof beforeTimestamp !== 'string') {
    return { error: 'beforeTimestamp is required' }
  }

  const date = new Date(beforeTimestamp)
  if (isNaN(date.getTime())) {
    return { error: 'beforeTimestamp must be a valid ISO 8601 date' }
  }

  return { beforeTimestamp }
}

// ── Add participant input ─────────────────────────────────────────────

export interface AddParticipantInput {
  userId: string
}

export function validateAddParticipantInput(
  body: unknown
): AddParticipantInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const { userId } = body as Record<string, unknown>

  if (!userId || typeof userId !== 'string') {
    return { error: 'userId is required' }
  }

  if (!isValidPrefixedId(userId, ID_PREFIXES.user)) {
    return { error: 'userId must be a valid user ID' }
  }

  return { userId }
}

// ── Message query params ──────────────────────────────────────────────

export interface MessageQueryParams {
  beforeTimestamp?: string
  beforeId?: string
  limit: number
}

export function validateMessageQueryParams(
  params: URLSearchParams
): MessageQueryParams | { error: string } {
  const beforeTimestamp = params.get('before_timestamp')
  const beforeId = params.get('before_id')
  const limitStr = params.get('limit')

  let limit = 30
  if (limitStr) {
    limit = parseInt(limitStr, 10)
    if (isNaN(limit) || limit < 1) {
      return { error: 'limit must be a positive integer' }
    }
    limit = Math.min(limit, 100)
  }

  if ((beforeTimestamp && !beforeId) || (!beforeTimestamp && beforeId)) {
    return { error: 'before_timestamp and before_id must be provided together' }
  }

  if (beforeTimestamp && beforeId) {
    const date = new Date(beforeTimestamp)
    if (isNaN(date.getTime())) {
      return { error: 'before_timestamp must be a valid ISO 8601 date' }
    }
    if (!isValidPrefixedId(beforeId, ID_PREFIXES.message)) {
      return { error: 'before_id must be a valid message ID' }
    }
    return { beforeTimestamp, beforeId, limit }
  }

  return { limit }
}

// ── File name sanitization ────────────────────────────────────────────

export function sanitizeFileName(originalName: string): string {
  // Extract extension
  const lastDot = originalName.lastIndexOf('.')
  const ext = lastDot >= 0 ? originalName.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : ''

  // Generate UUID-based filename
  const id = generateFileId()
  return ext ? `${id}.${ext}` : id
}

// ── Magic byte validation ─────────────────────────────────────────────

const MAGIC_BYTES: Record<string, number[][]> = {
  'image/jpeg': [[0xFF, 0xD8, 0xFF]],
  'image/png': [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]],
  'application/pdf': [[0x25, 0x50, 0x44, 0x46, 0x2D]], // %PDF-
}

export function validateFileMagicBytes(
  buffer: Uint8Array,
  declaredMimeType: string
): boolean {
  const signatures = MAGIC_BYTES[declaredMimeType]
  if (!signatures) return false

  return signatures.some((sig) => {
    if (buffer.length < sig.length) return false
    return sig.every((byte, i) => buffer[i] === byte)
  })
}
