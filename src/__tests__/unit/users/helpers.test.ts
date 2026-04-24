// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  userRowToResponse,
  userRowToPublicResponse,
  maskPhoneNumber,
  type UserRow,
} from '@/lib/users/helpers'

const mockRow: UserRow = {
  id: 'usr_SEED000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  line_user_id: 'U1234567890abcdef',
  email: null,
  display_name: '山田 太郎',
  avatar_url: 'https://profile.line-scdn.net/avatar.png',
  phone_number: '09012345678',
  phone_verified: true,
  role: 'member',
  job_category: '大工',
  qualifications: ['一級建築士', '電気工事士'],
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T01:00:00Z',
}

describe('maskPhoneNumber', () => {
  it('masks 11-digit Japanese mobile number', () => {
    expect(maskPhoneNumber('09012345678')).toBe('090-****-5678')
  })

  it('masks another 11-digit number', () => {
    expect(maskPhoneNumber('08098765432')).toBe('080-****-5432')
  })

  it('returns null for null input', () => {
    expect(maskPhoneNumber(null)).toBeNull()
  })

  it('masks non-11-digit number with fallback (7 digits)', () => {
    expect(maskPhoneNumber('0901234')).toBe('***1234')
  })

  it('masks short number (3 digits) with full mask', () => {
    expect(maskPhoneNumber('123')).toBe('****')
  })

  it('masks very short number (1 digit) with full mask', () => {
    expect(maskPhoneNumber('1')).toBe('****')
  })

  it('masks empty string with full mask', () => {
    expect(maskPhoneNumber('')).toBe('****')
  })

  it('masks non-11-digit number with fallback (13 digits with hyphens)', () => {
    expect(maskPhoneNumber('090-1234-5678')).toBe('*********5678')
  })
})

describe('userRowToResponse', () => {
  it('converts all fields from snake_case to camelCase', () => {
    const result = userRowToResponse(mockRow)
    expect(result.id).toBe(mockRow.id)
    expect(result.companyId).toBe(mockRow.company_id)
    expect(result.displayName).toBe(mockRow.display_name)
    expect(result.avatarUrl).toBe(mockRow.avatar_url)
    expect(result.phoneVerified).toBe(mockRow.phone_verified)
    expect(result.role).toBe(mockRow.role)
    expect(result.jobCategory).toBe(mockRow.job_category)
    expect(result.qualifications).toEqual(mockRow.qualifications)
    expect(result.createdAt).toBe(mockRow.created_at)
    expect(result.updatedAt).toBe(mockRow.updated_at)
  })

  it('masks phone number in response', () => {
    const result = userRowToResponse(mockRow)
    expect(result.phoneNumber).toBe('090-****-5678')
  })

  it('handles null phone_number', () => {
    const row = { ...mockRow, phone_number: null }
    const result = userRowToResponse(row)
    expect(result.phoneNumber).toBeNull()
  })

  it('does not include line_user_id in response', () => {
    const result = userRowToResponse(mockRow)
    expect('lineUserId' in result).toBe(false)
    expect('line_user_id' in result).toBe(false)
  })

  it('handles null qualifications as empty array', () => {
    const row = { ...mockRow, qualifications: null }
    const result = userRowToResponse(row)
    expect(result.qualifications).toEqual([])
  })

  it('handles empty qualifications array', () => {
    const row = { ...mockRow, qualifications: [] }
    const result = userRowToResponse(row)
    expect(result.qualifications).toEqual([])
  })

  it('handles null company_id', () => {
    const row = { ...mockRow, company_id: null }
    const result = userRowToResponse(row)
    expect(result.companyId).toBeNull()
  })

  it('handles null job_category', () => {
    const row = { ...mockRow, job_category: null }
    const result = userRowToResponse(row)
    expect(result.jobCategory).toBeNull()
  })
})

describe('userRowToPublicResponse', () => {
  it('includes only public fields', () => {
    const result = userRowToPublicResponse(mockRow)
    expect(result.id).toBe(mockRow.id)
    expect(result.companyId).toBe(mockRow.company_id)
    expect(result.displayName).toBe(mockRow.display_name)
    expect(result.avatarUrl).toBe(mockRow.avatar_url)
    expect(result.jobCategory).toBe(mockRow.job_category)
    expect(result.qualifications).toEqual(mockRow.qualifications)
    expect(result.createdAt).toBe(mockRow.created_at)
  })

  it('excludes private fields', () => {
    const result = userRowToPublicResponse(mockRow)
    const keys = Object.keys(result)
    expect(keys).not.toContain('phoneNumber')
    expect(keys).not.toContain('phoneVerified')
    expect(keys).not.toContain('lineUserId')
    expect(keys).not.toContain('role')
    expect(keys).not.toContain('updatedAt')
  })

  it('handles null qualifications as empty array', () => {
    const row = { ...mockRow, qualifications: null }
    const result = userRowToPublicResponse(row)
    expect(result.qualifications).toEqual([])
  })
})
