import { describe, it, expect } from 'vitest'
import {
  companyBadgeRowToResponse,
  badgeApplicationRowToResponse,
  isBadgeExpired,
  isBadgeInGracePeriod,
  BADGE_TYPE_LABELS,
} from './helpers'

describe('companyBadgeRowToResponse', () => {
  it('should convert snake_case row to camelCase response', () => {
    const row = {
      id: 'cbdg_7Ks9mRtXvL2nQpW4jH6bYa',
      company_id: 'cmp_3Fp8qNwZ1kM5xTgD9cE0Rb',
      badge_type: 'corporate',
      status: 'verified',
      verified_at: '2026-03-01T00:00:00Z',
      expires_at: '2027-03-01T00:00:00Z',
      metadata: { corporation_number: '1234567890123' },
      created_at: '2026-03-01T00:00:00Z',
      updated_at: '2026-03-01T00:00:00Z',
    }

    const response = companyBadgeRowToResponse(row)

    expect(response.id).toBe(row.id)
    expect(response.companyId).toBe(row.company_id)
    expect(response.badgeType).toBe(row.badge_type)
    expect(response.status).toBe(row.status)
    expect(response.verifiedAt).toBe(row.verified_at)
    expect(response.expiresAt).toBe(row.expires_at)
    expect(response.metadata).toEqual(row.metadata)
    expect(response.createdAt).toBe(row.created_at)
    expect(response.updatedAt).toBe(row.updated_at)
  })

  it('should handle null optional fields', () => {
    const row = {
      id: 'cbdg_7Ks9mRtXvL2nQpW4jH6bYa',
      company_id: 'cmp_3Fp8qNwZ1kM5xTgD9cE0Rb',
      badge_type: 'insurance',
      status: 'none',
      verified_at: null,
      expires_at: null,
      metadata: {},
      created_at: '2026-03-01T00:00:00Z',
      updated_at: '2026-03-01T00:00:00Z',
    }

    const response = companyBadgeRowToResponse(row)

    expect(response.verifiedAt).toBeNull()
    expect(response.expiresAt).toBeNull()
  })
})

describe('badgeApplicationRowToResponse', () => {
  it('should convert snake_case row to camelCase response', () => {
    const row = {
      id: 'bapp_5Hj2pLmN8wQ4rTgV1xYb0a',
      company_id: 'cmp_3Fp8qNwZ1kM5xTgD9cE0Rb',
      badge_type: 'construction_license',
      status: 'submitted',
      applicant_user_id: 'usr_9Kd4sRtX6vL1nQpW3jH8Ya',
      form_data: { license_number: 'ABC-12345' },
      document_urls: ['bapp_5Hj2pLmN8wQ4rTgV1xYb0a/doc1.pdf'],
      reviewer_admin_id: null,
      reviewed_at: null,
      rejection_reason: null,
      admin_notes: null,
      created_at: '2026-03-01T00:00:00Z',
      updated_at: '2026-03-01T00:00:00Z',
    }

    const response = badgeApplicationRowToResponse(row)

    expect(response.id).toBe(row.id)
    expect(response.companyId).toBe(row.company_id)
    expect(response.badgeType).toBe(row.badge_type)
    expect(response.status).toBe(row.status)
    expect(response.applicantUserId).toBe(row.applicant_user_id)
    expect(response.formData).toEqual(row.form_data)
    expect(response.documentUrls).toEqual(row.document_urls)
    expect(response.reviewerAdminId).toBeNull()
    expect(response.reviewedAt).toBeNull()
    expect(response.rejectionReason).toBeNull()
    expect(response.adminNotes).toBeNull()
    expect(response.createdAt).toBe(row.created_at)
    expect(response.updatedAt).toBe(row.updated_at)
  })

  it('should handle reviewed application', () => {
    const row = {
      id: 'bapp_5Hj2pLmN8wQ4rTgV1xYb0a',
      company_id: 'cmp_3Fp8qNwZ1kM5xTgD9cE0Rb',
      badge_type: 'corporate',
      status: 'rejected',
      applicant_user_id: 'usr_9Kd4sRtX6vL1nQpW3jH8Ya',
      form_data: {},
      document_urls: [],
      reviewer_admin_id: 'adm_SEED000000000000000001',
      reviewed_at: '2026-03-02T00:00:00Z',
      rejection_reason: '書類不備',
      admin_notes: '法人番号が確認できません',
      created_at: '2026-03-01T00:00:00Z',
      updated_at: '2026-03-02T00:00:00Z',
    }

    const response = badgeApplicationRowToResponse(row)

    expect(response.reviewerAdminId).toBe(row.reviewer_admin_id)
    expect(response.reviewedAt).toBe(row.reviewed_at)
    expect(response.rejectionReason).toBe(row.rejection_reason)
    expect(response.adminNotes).toBe(row.admin_notes)
  })
})

describe('isBadgeExpired', () => {
  it('should return false for null expiresAt', () => {
    expect(isBadgeExpired(null)).toBe(false)
  })

  it('should return false for future date', () => {
    const future = new Date()
    future.setFullYear(future.getFullYear() + 1)
    expect(isBadgeExpired(future)).toBe(false)
  })

  it('should return true for past date', () => {
    const past = new Date()
    past.setFullYear(past.getFullYear() - 1)
    expect(isBadgeExpired(past)).toBe(true)
  })
})

describe('isBadgeInGracePeriod', () => {
  it('should return false for null expiresAt', () => {
    expect(isBadgeInGracePeriod(null)).toBe(false)
  })

  it('should return false for future date (not expired)', () => {
    const future = new Date()
    future.setFullYear(future.getFullYear() + 1)
    expect(isBadgeInGracePeriod(future)).toBe(false)
  })

  it('should return true for date expired within 30 days', () => {
    const recent = new Date()
    recent.setDate(recent.getDate() - 15) // 15 days ago
    expect(isBadgeInGracePeriod(recent)).toBe(true)
  })

  it('should return false for date expired more than 30 days ago', () => {
    const old = new Date()
    old.setDate(old.getDate() - 60) // 60 days ago
    expect(isBadgeInGracePeriod(old)).toBe(false)
  })
})

describe('BADGE_TYPE_LABELS', () => {
  it('should have labels for all 7 badge types', () => {
    expect(Object.keys(BADGE_TYPE_LABELS)).toHaveLength(7)
    expect(BADGE_TYPE_LABELS.identity).toBe('本人確認済')
    expect(BADGE_TYPE_LABELS.corporate).toBe('法人確認済')
    expect(BADGE_TYPE_LABELS.construction_license).toBe('建設業許可')
    expect(BADGE_TYPE_LABELS.insurance).toBe('保険加入')
    expect(BADGE_TYPE_LABELS.ccus).toBe('CCUS登録')
    expect(BADGE_TYPE_LABELS.greensite).toBe('グリーンサイト')
    expect(BADGE_TYPE_LABELS.antisocial).toBe('反社チェック済')
  })
})
