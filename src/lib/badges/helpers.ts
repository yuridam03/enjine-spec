import type { BadgeType } from '@/types/domain'
import type { Json } from '@/types/database'

// ── Row types (snake_case from DB) ─────────────────────────────────────

export interface CompanyBadgeRow {
  id: string
  company_id: string
  badge_type: string
  status: string
  verified_at: string | null
  expires_at: string | null
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface BadgeApplicationRow {
  id: string
  company_id: string
  badge_type: string
  status: string
  applicant_user_id: string
  form_data: Json
  document_urls: string[]
  reviewer_admin_id: string | null
  reviewed_at: string | null
  rejection_reason: string | null
  admin_notes: string | null
  created_at: string
  updated_at: string
  [key: string]: unknown // allow joined fields
}

// ── Response types (camelCase for API) ─────────────────────────────────

export interface CompanyBadgeResponse {
  id: string
  companyId: string
  badgeType: string
  status: string
  verifiedAt: string | null
  expiresAt: string | null
  metadata: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface BadgeApplicationResponse {
  id: string
  companyId: string
  badgeType: string
  status: string
  applicantUserId: string
  formData: Json
  documentUrls: string[]
  reviewerAdminId: string | null
  reviewedAt: string | null
  rejectionReason: string | null
  adminNotes: string | null
  createdAt: string
  updatedAt: string
}

// ── Row → Response converters ──────────────────────────────────────────

export function companyBadgeRowToResponse(row: CompanyBadgeRow): CompanyBadgeResponse {
  return {
    id: row.id,
    companyId: row.company_id,
    badgeType: row.badge_type,
    status: row.status,
    verifiedAt: row.verified_at,
    expiresAt: row.expires_at,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function badgeApplicationRowToResponse(row: BadgeApplicationRow): BadgeApplicationResponse {
  return {
    id: row.id,
    companyId: row.company_id,
    badgeType: row.badge_type,
    status: row.status,
    applicantUserId: row.applicant_user_id,
    formData: row.form_data,
    documentUrls: row.document_urls,
    reviewerAdminId: row.reviewer_admin_id,
    reviewedAt: row.reviewed_at,
    rejectionReason: row.rejection_reason,
    adminNotes: row.admin_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ── Badge status helpers ───────────────────────────────────────────────

const GRACE_PERIOD_DAYS = 30

export function isBadgeExpired(expiresAt: Date | null): boolean {
  if (!expiresAt) return false
  return new Date() > expiresAt
}

export function isBadgeInGracePeriod(expiresAt: Date | null): boolean {
  if (!expiresAt) return false
  const now = new Date()
  if (now <= expiresAt) return false
  const graceEnd = new Date(expiresAt.getTime())
  graceEnd.setDate(graceEnd.getDate() + GRACE_PERIOD_DAYS)
  return now <= graceEnd
}

// ── Badge type labels (日本語) ─────────────────────────────────────────

export const BADGE_TYPE_LABELS: Record<BadgeType, string> = {
  identity: '本人確認済',
  corporate: '法人確認済',
  construction_license: '建設業許可',
  insurance: '保険加入',
  ccus: 'CCUS登録',
  greensite: 'グリーンサイト',
  antisocial: '反社チェック済',
}
