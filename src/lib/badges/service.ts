/**
 * Unified badge view service
 *
 * Combines companies table (identity, antisocial) with company_badges table (5 new types)
 * to provide a unified 7-badge view. Also handles badge application CRUD and review flows.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import type {
  NewBadgeType,
  BadgeType,
  BadgeStatus,
  UnifiedBadgeInfo,
} from '@/types/domain'
import type { Database, Json } from '@/types/database'
import { isBadgeExpired, isBadgeInGracePeriod, type BadgeApplicationRow } from './helpers'
import { onBadgeApproved } from './billing-hooks'

// ── Legacy status mapping ────────────────────────────────────────────────

const NEW_BADGE_TYPES: NewBadgeType[] = [
  'corporate',
  'construction_license',
  'insurance',
  'ccus',
  'greensite',
]

function verificationStatusToBadgeStatus(vs: string): BadgeStatus {
  switch (vs) {
    case 'verified':
      return 'verified'
    case 'pending':
      return 'pending'
    case 'none':
    case 'failed':
    default:
      return 'none'
  }
}

// ── buildUnifiedBadgeView (pure, testable) ───────────────────────────────

interface LegacyCompanyBadgeData {
  identity_verification_status: string
  anti_social_check_status: string
  anti_social_check_expires_at: string | null
}

interface NewBadgeRow {
  badge_type: string
  status: string
  verified_at: string | null
  expires_at: string | null
}

export function buildUnifiedBadgeView(
  company: LegacyCompanyBadgeData | null,
  badges: NewBadgeRow[] | null,
): UnifiedBadgeInfo[] {
  const result: UnifiedBadgeInfo[] = []

  // Legacy: identity
  const identityStatus = company
    ? verificationStatusToBadgeStatus(company.identity_verification_status)
    : 'none'
  result.push({
    badgeType: 'identity' as BadgeType,
    status: identityStatus,
    verifiedAt: null,
    expiresAt: null,
    isExpired: false,
    isGracePeriod: false,
  })

  // Legacy: antisocial
  const antisocialStatus = company
    ? verificationStatusToBadgeStatus(company.anti_social_check_status)
    : 'none'
  const antisocialExpires = company?.anti_social_check_expires_at
    ? new Date(company.anti_social_check_expires_at)
    : null
  result.push({
    badgeType: 'antisocial' as BadgeType,
    status: antisocialStatus,
    verifiedAt: null,
    expiresAt: antisocialExpires ? antisocialExpires.toISOString() : null,
    isExpired: isBadgeExpired(antisocialExpires),
    isGracePeriod: isBadgeInGracePeriod(antisocialExpires),
  })

  // New 5 badge types
  const badgeMap = new Map<string, NewBadgeRow>()
  if (badges) {
    for (const b of badges) {
      badgeMap.set(b.badge_type, b)
    }
  }

  for (const bt of NEW_BADGE_TYPES) {
    const row = badgeMap.get(bt)
    const expiresAt = row?.expires_at ? new Date(row.expires_at) : null
    result.push({
      badgeType: bt as BadgeType,
      status: (row?.status as BadgeStatus) ?? 'none',
      verifiedAt: row?.verified_at ?? null,
      expiresAt: row?.expires_at ?? null,
      isExpired: isBadgeExpired(expiresAt),
      isGracePeriod: isBadgeInGracePeriod(expiresAt),
    })
  }

  return result
}

// ── getCompanyBadges ─────────────────────────────────────────────────────

export async function getCompanyBadges(companyId: string): Promise<UnifiedBadgeInfo[]> {
  const supabase = createAdminClient()

  const { data: company } = await supabase
    .from('companies')
    .select('identity_verification_status, anti_social_check_status, anti_social_check_expires_at')
    .eq('id', companyId)
    .single()

  const { data: badges } = await supabase
    .from('company_badges')
    .select('badge_type, status, verified_at, expires_at')
    .eq('company_id', companyId)

  return buildUnifiedBadgeView(company, badges)
}

// ── getCompanyBadgeSummary ───────────────────────────────────────────────

export async function getCompanyBadgeSummary(companyId: string): Promise<{
  verifiedCount: number
  hasAnyVerified: boolean
}> {
  const badges = await getCompanyBadges(companyId)
  const verifiedCount = badges.filter(b => b.status === 'verified' && !b.isExpired).length
  return {
    verifiedCount,
    hasAnyVerified: verifiedCount > 0,
  }
}

// ── createBadgeApplication ───────────────────────────────────────────────

export async function createBadgeApplication(params: {
  applicationId?: string
  companyId: string
  badgeType: NewBadgeType
  applicantUserId: string
  formData: Json
  documentUrls: string[]
}): Promise<BadgeApplicationRow> {
  const supabase = createAdminClient()

  // Check for active (submitted/under_review) application
  const { data: activeApp } = await supabase
    .from('badge_applications')
    .select('id')
    .eq('company_id', params.companyId)
    .eq('badge_type', params.badgeType)
    .in('status', ['submitted', 'under_review'])
    .limit(1)
    .maybeSingle()

  if (activeApp) {
    throw new Error('Active application already exists')
  }

  const applicationId = params.applicationId ?? generatePrefixedId(ID_PREFIXES.badgeApplication)
  const now = new Date().toISOString()

  // Insert badge application
  const { data: application, error: insertError } = await supabase
    .from('badge_applications')
    .insert({
      id: applicationId,
      company_id: params.companyId,
      badge_type: params.badgeType,
      status: 'submitted',
      applicant_user_id: params.applicantUserId,
      form_data: params.formData,
      document_urls: params.documentUrls,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (insertError || !application) {
    throw new Error(`Failed to create badge application: ${insertError?.message ?? 'unknown'}`)
  }

  // Upsert company_badges to 'pending' (row may not exist for first application)
  await supabase
    .from('company_badges')
    .upsert({
      id: generatePrefixedId(ID_PREFIXES.companyBadge),
      company_id: params.companyId,
      badge_type: params.badgeType,
      status: 'pending',
      created_at: now,
      updated_at: now,
    }, {
      onConflict: 'company_id,badge_type',
    })

  return application as BadgeApplicationRow
}

// ── approveBadgeApplication ──────────────────────────────────────────────

const REVIEWABLE_STATUSES = ['submitted', 'under_review']

export async function approveBadgeApplication(params: {
  applicationId: string
  adminId: string
  adminNotes?: string
  expiresInDays?: number
  /** Exact expiration date (ISO string or YYYY-MM-DD). Takes precedence over expiresInDays. */
  expiresAt?: string
  /** Badge-specific metadata to store in company_badges.metadata */
  metadata?: Record<string, unknown>
}): Promise<void> {
  const supabase = createAdminClient()
  const now = new Date().toISOString()

  // Fetch application
  const { data: application, error: fetchError } = await supabase
    .from('badge_applications')
    .select('id, company_id, badge_type, status, document_urls')
    .eq('id', params.applicationId)
    .single()

  if (fetchError || !application) {
    throw new Error('Application not found')
  }

  if (!REVIEWABLE_STATUSES.includes(application.status)) {
    throw new Error('Application is not in a reviewable status')
  }

  // Update application → approved (optimistic lock)
  const expiresAt = params.expiresAt
    ? new Date(params.expiresAt).toISOString()
    : params.expiresInDays
      ? new Date(Date.now() + params.expiresInDays * 86400000).toISOString()
      : null

  const { data: updatedApp, error: updateError } = await supabase
    .from('badge_applications')
    .update({
      status: 'approved',
      reviewer_admin_id: params.adminId,
      reviewed_at: now,
      admin_notes: params.adminNotes ?? null,
      document_urls: [] as string[],
      updated_at: now,
    })
    .eq('id', params.applicationId)
    .eq('status', application.status)
    .select('id')
    .maybeSingle()

  if (updateError || !updatedApp) {
    throw new Error('Application was already processed by another admin')
  }

  // Upsert company_badges → verified (row may not exist if createBadgeApplication had issues)
  const badgeUpsert: Database['public']['Tables']['company_badges']['Insert'] = {
    id: generatePrefixedId(ID_PREFIXES.companyBadge),
    company_id: application.company_id,
    badge_type: application.badge_type,
    status: 'verified',
    verified_at: now,
    created_at: now,
    updated_at: now,
  }
  if (expiresAt) {
    badgeUpsert.expires_at = expiresAt
  }
  if (params.metadata) {
    badgeUpsert.metadata = params.metadata as Json
  }

  await supabase
    .from('company_badges')
    .upsert(badgeUpsert, {
      onConflict: 'company_id,badge_type',
    })

  // Fire-and-forget: delete documents from storage
  if (application.document_urls && application.document_urls.length > 0) {
    deleteBadgeDocumentsQuiet(application.document_urls as string[])
  }

  // Billing hook: check if this is the first verified badge
  const { verifiedCount } = await getCompanyBadgeSummary(application.company_id)
  onBadgeApproved({
    companyId: application.company_id,
    badgeType: application.badge_type as BadgeType,
    isFirstBadge: verifiedCount === 1,
    totalVerifiedCount: verifiedCount,
  }).catch((err) => {
    console.error('[badge-service] Billing hook failed (non-blocking):', err)
  })
}

// ── rejectBadgeApplication ───────────────────────────────────────────────

export async function rejectBadgeApplication(params: {
  applicationId: string
  adminId: string
  rejectionReason: string
  adminNotes?: string
}): Promise<void> {
  const supabase = createAdminClient()
  const now = new Date().toISOString()

  // Fetch application
  const { data: application, error: fetchError } = await supabase
    .from('badge_applications')
    .select('id, company_id, badge_type, status, document_urls')
    .eq('id', params.applicationId)
    .single()

  if (fetchError || !application) {
    throw new Error('Application not found')
  }

  if (!REVIEWABLE_STATUSES.includes(application.status)) {
    throw new Error('Application is not in a reviewable status')
  }

  // Update application → rejected
  const { data: updatedApp, error: updateError } = await supabase
    .from('badge_applications')
    .update({
      status: 'rejected',
      reviewer_admin_id: params.adminId,
      reviewed_at: now,
      rejection_reason: params.rejectionReason,
      admin_notes: params.adminNotes ?? null,
      document_urls: [] as string[],
      updated_at: now,
    })
    .eq('id', params.applicationId)
    .eq('status', application.status)
    .select('id')
    .maybeSingle()

  if (updateError || !updatedApp) {
    throw new Error('Application was already processed by another admin')
  }

  // Upsert company_badges → none (row may not exist)
  await supabase
    .from('company_badges')
    .upsert({
      id: generatePrefixedId(ID_PREFIXES.companyBadge),
      company_id: application.company_id,
      badge_type: application.badge_type,
      status: 'none',
      created_at: now,
      updated_at: now,
    }, {
      onConflict: 'company_id,badge_type',
    })

  // Fire-and-forget: delete documents from storage
  if (application.document_urls && application.document_urls.length > 0) {
    deleteBadgeDocumentsQuiet(application.document_urls as string[])
  }
}

// ── Internal: quiet document deletion ────────────────────────────────────

function deleteBadgeDocumentsQuiet(documentUrls: string[]): void {
  try {
    const supabase = createAdminClient()
    supabase.storage
      .from('badge-documents')
      .remove(documentUrls)
      .catch((err: unknown) => {
        console.error('Failed to delete badge documents (non-blocking):', err)
      })
  } catch (err) {
    console.error('Failed to delete badge documents (non-blocking):', err)
  }
}
