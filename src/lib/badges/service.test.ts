import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NewBadgeType, BadgeStatus, VerificationStatus } from '@/types/domain'

// ── Mock setup ────────────────────────────────────────────────────────────

type MockResult = { data: unknown; error: unknown }
const queryResults: MockResult[] = []
let queryIndex = 0

function pushResult(data: unknown, error: unknown = null) {
  queryResults.push({ data, error })
}

function chainable(): Record<string, unknown> {
  const obj: Record<string, unknown> = {}
  const methods = ['select', 'eq', 'in', 'insert', 'update', 'neq', 'gte', 'lte', 'order', 'limit', 'range', 'ilike']
  for (const m of methods) {
    obj[m] = () => obj
  }
  obj.upsert = () => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null })
  }
  obj.single = () => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null })
  }
  obj.maybeSingle = () => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null })
  }
  // thenable for queries without .single()
  obj.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null }).then(resolve, reject)
  }
  return obj
}

const mockRemove = vi.fn().mockResolvedValue({ data: [], error: null })

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => chainable(),
    storage: { from: () => ({ remove: mockRemove, createSignedUrls: vi.fn() }) },
  }),
}))

vi.mock('@/lib/id', () => ({
  generatePrefixedId: (prefix: string) => `${prefix}_TESTID00000000000000000`,
  ID_PREFIXES: { badgeApplication: 'bapp', companyBadge: 'cbdg' },
}))

import {
  getCompanyBadges,
  getCompanyBadgeSummary,
  createBadgeApplication,
  approveBadgeApplication,
  rejectBadgeApplication,
  buildUnifiedBadgeView,
} from './service'

beforeEach(() => {
  vi.clearAllMocks()
  queryResults.length = 0
  queryIndex = 0
})

// ── buildUnifiedBadgeView (pure function, no mocks needed) ───────────────

describe('buildUnifiedBadgeView', () => {
  it('should return 7 badges combining legacy + new', () => {
    const company = {
      identity_verification_status: 'verified' as VerificationStatus,
      anti_social_check_status: 'none' as VerificationStatus,
      anti_social_check_expires_at: null,
    }
    const badges = [
      { badge_type: 'corporate', status: 'verified', verified_at: '2026-01-01T00:00:00Z', expires_at: '2027-01-01T00:00:00Z' },
      { badge_type: 'construction_license', status: 'pending', verified_at: null, expires_at: null },
      { badge_type: 'insurance', status: 'none', verified_at: null, expires_at: null },
      { badge_type: 'ccus', status: 'none', verified_at: null, expires_at: null },
      { badge_type: 'greensite', status: 'none', verified_at: null, expires_at: null },
    ]

    const result = buildUnifiedBadgeView(company, badges)

    expect(result).toHaveLength(7)

    const identity = result.find(b => b.badgeType === 'identity')!
    expect(identity.status).toBe('verified')
    expect(identity.isExpired).toBe(false)

    const antisocial = result.find(b => b.badgeType === 'antisocial')!
    expect(antisocial.status).toBe('none')

    const corporate = result.find(b => b.badgeType === 'corporate')!
    expect(corporate.status).toBe('verified')
    expect(corporate.verifiedAt).toBe('2026-01-01T00:00:00Z')
    expect(corporate.expiresAt).toBe('2027-01-01T00:00:00Z')
  })

  it('should map legacy verification statuses to badge statuses', () => {
    const testCases: { input: VerificationStatus; expected: BadgeStatus }[] = [
      { input: 'none', expected: 'none' },
      { input: 'pending', expected: 'pending' },
      { input: 'verified', expected: 'verified' },
      { input: 'failed', expected: 'none' },
    ]

    for (const { input, expected } of testCases) {
      const company = {
        identity_verification_status: input,
        anti_social_check_status: 'none' as VerificationStatus,
        anti_social_check_expires_at: null,
      }
      const result = buildUnifiedBadgeView(company, [])
      const identity = result.find(b => b.badgeType === 'identity')!
      expect(identity.status).toBe(expected)
    }
  })

  it('should handle missing new badges with default none status', () => {
    const company = {
      identity_verification_status: 'none' as VerificationStatus,
      anti_social_check_status: 'none' as VerificationStatus,
      anti_social_check_expires_at: null,
    }

    const result = buildUnifiedBadgeView(company, [])

    const newBadgeTypes: NewBadgeType[] = ['corporate', 'construction_license', 'insurance', 'ccus', 'greensite']
    for (const bt of newBadgeTypes) {
      const badge = result.find(b => b.badgeType === bt)!
      expect(badge.status).toBe('none')
      expect(badge.verifiedAt).toBeNull()
      expect(badge.expiresAt).toBeNull()
    }
  })

  it('should detect expired badges', () => {
    const past = new Date()
    past.setFullYear(past.getFullYear() - 1)

    const company = {
      identity_verification_status: 'none' as VerificationStatus,
      anti_social_check_status: 'verified' as VerificationStatus,
      anti_social_check_expires_at: past.toISOString(),
    }

    const result = buildUnifiedBadgeView(company, [])
    const antisocial = result.find(b => b.badgeType === 'antisocial')!
    expect(antisocial.isExpired).toBe(true)
  })
})

// ── getCompanyBadges ─────────────────────────────────────────────────────

describe('getCompanyBadges', () => {
  it('should fetch company and badges, return 7 unified badges', async () => {
    // Query 1: companies table (.single())
    pushResult({
      identity_verification_status: 'verified',
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
    })
    // Query 2: company_badges table (no .single() — thenable)
    pushResult([
      { badge_type: 'corporate', status: 'verified', verified_at: '2026-01-01T00:00:00Z', expires_at: null },
    ])

    const result = await getCompanyBadges('cmp_test')

    expect(result).toHaveLength(7)
    const identity = result.find(b => b.badgeType === 'identity')!
    expect(identity.status).toBe('verified')
    const corporate = result.find(b => b.badgeType === 'corporate')!
    expect(corporate.status).toBe('verified')
  })
})

// ── getCompanyBadgeSummary ───────────────────────────────────────────────

describe('getCompanyBadgeSummary', () => {
  it('should count verified badges', async () => {
    // Query 1: companies table
    pushResult({
      identity_verification_status: 'verified',
      anti_social_check_status: 'verified',
      anti_social_check_expires_at: null,
    })
    // Query 2: company_badges
    pushResult([
      { badge_type: 'corporate', status: 'verified', verified_at: '2026-01-01T00:00:00Z', expires_at: null },
      { badge_type: 'ccus', status: 'none', verified_at: null, expires_at: null },
    ])

    const result = await getCompanyBadgeSummary('cmp_test')

    expect(result.verifiedCount).toBe(3) // identity + antisocial + corporate
    expect(result.hasAnyVerified).toBe(true)
  })

  it('should return 0 when no badges verified', async () => {
    pushResult({
      identity_verification_status: 'none',
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
    })
    pushResult([])

    const result = await getCompanyBadgeSummary('cmp_test')
    expect(result.verifiedCount).toBe(0)
    expect(result.hasAnyVerified).toBe(false)
  })
})

// ── createBadgeApplication ───────────────────────────────────────────────

describe('createBadgeApplication', () => {
  it('should check for active application, create application, and update badge status', async () => {
    // Query 1: check active (.maybeSingle() — no active app)
    pushResult(null)
    // Query 2: insert badge_applications (.single())
    pushResult({
      id: 'bapp_TESTID00000000000000000',
      company_id: 'cmp_test',
      badge_type: 'corporate',
      status: 'submitted',
      applicant_user_id: 'usr_test',
      form_data: { corp_number: '123' },
      document_urls: ['path/doc.pdf'],
      reviewer_admin_id: null,
      reviewed_at: null,
      rejection_reason: null,
      admin_notes: null,
      created_at: '2026-03-17T00:00:00Z',
      updated_at: '2026-03-17T00:00:00Z',
    })
    // Query 3: upsert company_badges (thenable)
    pushResult({})

    const result = await createBadgeApplication({
      companyId: 'cmp_test',
      badgeType: 'corporate',
      applicantUserId: 'usr_test',
      formData: { corp_number: '123' },
      documentUrls: ['path/doc.pdf'],
    })

    expect(result.id).toBe('bapp_TESTID00000000000000000')
    expect(result.status).toBe('submitted')
  })

  it('should throw on duplicate active application', async () => {
    // Active application found (.maybeSingle() returns a row)
    pushResult({ id: 'bapp_existing' })

    await expect(
      createBadgeApplication({
        companyId: 'cmp_test',
        badgeType: 'corporate',
        applicantUserId: 'usr_test',
        formData: {},
        documentUrls: [],
      })
    ).rejects.toThrow('Active application already exists')
  })
})

// ── approveBadgeApplication ──────────────────────────────────────────────

describe('approveBadgeApplication', () => {
  it('should update application status, badge status, clear docs', async () => {
    // Query 1: fetch application (.single())
    pushResult({
      id: 'bapp_test',
      company_id: 'cmp_test',
      badge_type: 'corporate',
      status: 'submitted',
      document_urls: ['path/doc1.pdf'],
    })
    // Query 2: update badge_applications (.single())
    pushResult({})
    // Query 3: upsert company_badges (thenable via upsert)
    pushResult({})
    // Query 4: getCompanyBadgeSummary → getCompanyBadges → companies (.single())
    pushResult({
      identity_verification_status: 'none',
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
    })
    // Query 5: getCompanyBadgeSummary → getCompanyBadges → company_badges (thenable)
    pushResult([
      { badge_type: 'corporate', status: 'verified', verified_at: '2026-01-01T00:00:00Z', expires_at: null },
    ])

    await expect(
      approveBadgeApplication({
        applicationId: 'bapp_test',
        adminId: 'adm_test',
        adminNotes: 'Looks good',
      })
    ).resolves.toBeUndefined()
  })

  it('should throw on invalid status', async () => {
    pushResult({
      id: 'bapp_test',
      company_id: 'cmp_test',
      badge_type: 'corporate',
      status: 'approved',
      document_urls: [],
    })

    await expect(
      approveBadgeApplication({
        applicationId: 'bapp_test',
        adminId: 'adm_test',
      })
    ).rejects.toThrow('Application is not in a reviewable status')
  })

  it('should throw on application not found', async () => {
    pushResult(null)

    await expect(
      approveBadgeApplication({
        applicationId: 'bapp_notfound',
        adminId: 'adm_test',
      })
    ).rejects.toThrow('Application not found')
  })
})

// ── rejectBadgeApplication ───────────────────────────────────────────────

describe('rejectBadgeApplication', () => {
  it('should update application status, badge status to none, clear docs', async () => {
    // Query 1: fetch application
    pushResult({
      id: 'bapp_test',
      company_id: 'cmp_test',
      badge_type: 'insurance',
      status: 'submitted',
      document_urls: ['path/doc1.pdf'],
    })
    // Query 2: update badge_applications (.single())
    pushResult({})
    // Query 3: upsert company_badges (thenable via upsert)
    pushResult({})

    await expect(
      rejectBadgeApplication({
        applicationId: 'bapp_test',
        adminId: 'adm_test',
        rejectionReason: '書類不備',
        adminNotes: '再提出をお願いします',
      })
    ).resolves.toBeUndefined()
  })

  it('should throw on invalid status', async () => {
    pushResult({
      id: 'bapp_test',
      company_id: 'cmp_test',
      badge_type: 'insurance',
      status: 'rejected',
      document_urls: [],
    })

    await expect(
      rejectBadgeApplication({
        applicationId: 'bapp_test',
        adminId: 'adm_test',
        rejectionReason: '不備',
      })
    ).rejects.toThrow('Application is not in a reviewable status')
  })

  it('should accept under_review status', async () => {
    pushResult({
      id: 'bapp_test',
      company_id: 'cmp_test',
      badge_type: 'ccus',
      status: 'under_review',
      document_urls: [],
    })
    pushResult({})
    pushResult({})

    await expect(
      rejectBadgeApplication({
        applicationId: 'bapp_test',
        adminId: 'adm_test',
        rejectionReason: '確認不可',
      })
    ).resolves.toBeUndefined()
  })
})
