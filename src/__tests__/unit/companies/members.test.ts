// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  memberRowToResponse,
  normalizeInviteCode,
  mapRpcErrorToResponse,
  type MemberRow,
} from '@/lib/companies/members'

const mockRow: MemberRow = {
  id: 'usr_SEED000000000000000001',
  display_name: '田中太郎',
  avatar_url: 'https://example.com/avatar.png',
  role: 'admin',
  job_category: '大工',
  created_at: '2026-03-13T00:00:00Z',
}

describe('memberRowToResponse', () => {
  it('converts all fields from snake_case to camelCase', () => {
    const result = memberRowToResponse(mockRow)
    expect(result.id).toBe(mockRow.id)
    expect(result.displayName).toBe(mockRow.display_name)
    expect(result.avatarUrl).toBe(mockRow.avatar_url)
    expect(result.role).toBe(mockRow.role)
    expect(result.jobCategory).toBe(mockRow.job_category)
    expect(result.createdAt).toBe(mockRow.created_at)
  })

  it('handles null values', () => {
    const row: MemberRow = {
      ...mockRow,
      avatar_url: null,
      job_category: null,
    }
    const result = memberRowToResponse(row)
    expect(result.avatarUrl).toBeNull()
    expect(result.jobCategory).toBeNull()
  })
})

describe('normalizeInviteCode', () => {
  it('trims whitespace', () => {
    expect(normalizeInviteCode('  ABCD1234  ')).toBe('ABCD1234')
  })

  it('converts to uppercase', () => {
    expect(normalizeInviteCode('abcd1234')).toBe('ABCD1234')
  })

  it('handles mixed case with spaces', () => {
    expect(normalizeInviteCode(' AbCd1234 ')).toBe('ABCD1234')
  })
})

describe('mapRpcErrorToResponse', () => {
  it('maps INVALID_INVITE_CODE to 404', async () => {
    const res = mapRpcErrorToResponse({ message: 'INVALID_INVITE_CODE' })
    expect(res.status).toBe(404)
    const data = await res.json()
    expect(data.error).toBe('INVALID_INVITE_CODE')
  })

  it('maps USER_ALREADY_IN_COMPANY to 409', async () => {
    const res = mapRpcErrorToResponse({ message: 'USER_ALREADY_IN_COMPANY' })
    expect(res.status).toBe(409)
    const data = await res.json()
    expect(data.error).toBe('Already belongs to a company')
  })

  it('maps CANNOT_CHANGE_OWN_ROLE to 400', async () => {
    const res = mapRpcErrorToResponse({ message: 'CANNOT_CHANGE_OWN_ROLE' })
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('Cannot change own role')
  })

  it('maps MEMBER_NOT_FOUND to 404', async () => {
    const res = mapRpcErrorToResponse({ message: 'MEMBER_NOT_FOUND' })
    expect(res.status).toBe(404)
    const data = await res.json()
    expect(data.error).toBe('Member not found')
  })

  it('maps LAST_ADMIN_CANNOT_DEMOTE to 400', async () => {
    const res = mapRpcErrorToResponse({ message: 'LAST_ADMIN_CANNOT_DEMOTE' })
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('At least one admin required')
  })

  it('maps LAST_ADMIN_CANNOT_REMOVE to 400', async () => {
    const res = mapRpcErrorToResponse({ message: 'LAST_ADMIN_CANNOT_REMOVE' })
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('At least one admin required')
  })

  it('maps CANNOT_REMOVE_SELF to 400', async () => {
    const res = mapRpcErrorToResponse({ message: 'CANNOT_REMOVE_SELF' })
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('Cannot remove yourself')
  })

  it('maps INVALID_ROLE to 400', async () => {
    const res = mapRpcErrorToResponse({ message: 'INVALID_ROLE' })
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('Invalid role')
  })

  it('maps REQUESTING_USER_NOT_ADMIN to 403', async () => {
    const res = mapRpcErrorToResponse({ message: 'REQUESTING_USER_NOT_ADMIN' })
    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.error).toBe('Admin role required')
  })

  it('maps unknown error to 500', async () => {
    const res = mapRpcErrorToResponse({ message: 'something unexpected' })
    expect(res.status).toBe(500)
    const data = await res.json()
    expect(data.error).toBe('Internal server error')
  })
})
