/**
 * Greensite (グリーンサイト) badge configuration
 *
 * - Form config for badge application
 * - Review guidance for admin manual review
 * - Metadata type and builder
 * - Validation for greensiteCompanyCode field
 */

import type { BadgeFormConfig } from '@/components/badges/BadgeApplicationForm'
import type { ReviewGuidance } from './ccus-config'

// ── Metadata ─────────────────────────────────────────────────────────────

export interface GreensiteBadgeMetadata {
  greensiteCompanyCode?: string
  verificationMethod: 'manual_review'
  [key: string]: unknown
}

// ── Form config ──────────────────────────────────────────────────────────

export const GREENSITE_BADGE_FORM_CONFIG: BadgeFormConfig = {
  badgeType: 'greensite',
  title: 'グリーンサイト登録確認バッジの申請',
  description:
    'グリーンサイト（MCデータプラス）への登録を確認するバッジです。' +
    '登録証PDFまたは登録画面のスクリーンショットをアップロードしてください。',
  fields: [
    {
      name: 'greensiteCompanyCode',
      label: 'グリーンサイト企業コード',
      type: 'text',
      required: false,
      placeholder: '例: 1234567',
      helpText: '照合補助用です。不明な場合は空欄で構いません。',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions:
      'グリーンサイトの登録証PDF、または登録画面のスクリーンショットをアップロードしてください（最大3枚）。\n' +
      '企業名と登録番号が確認できるものをお願いします。',
  },
}

// ── Review guidance ──────────────────────────────────────────────────────

export const GREENSITE_REVIEW_GUIDANCE: ReviewGuidance = {
  title: 'グリーンサイト登録確認バッジ — 審査チェックリスト',
  checkpoints: [
    '登録証PDFまたはスクリーンショットが鮮明で読み取り可能か',
    '書類に表示されている企業名が申請企業と一致するか',
    'グリーンサイト企業コード（入力されている場合）が書類の情報と一致するか',
    '登録証の有効期限が切れていないか（期限が表示されている場合）',
    '画像の加工・改ざんの形跡がないか',
  ],
}

// ── Rejection presets ────────────────────────────────────────────────────

export const GREENSITE_REJECTION_PRESETS = [
  '登録証/スクショが不鮮明で読み取れません。鮮明な画像を再アップロードしてください',
  '企業名が申請企業と一致しません',
  'グリーンサイト企業コードが書類の情報と一致しません',
  '登録証の有効期限が切れています',
  '画像の加工・改ざんの疑いがあります',
]

// ── Expiration ────────────────────────────────────────────────────────────

export const GREENSITE_BADGE_EXPIRES_DAYS = 365

// ── Validation ───────────────────────────────────────────────────────────

export function validateGreensiteFormData(
  formData: Record<string, unknown>,
): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const raw = formData.greensiteCompanyCode

  // undefined / null → skip (optional field)
  if (raw === undefined || raw === null) {
    return { valid: true, errors }
  }

  // Non-string types → error
  if (typeof raw !== 'string') {
    errors.push('グリーンサイト企業コードは文字列で入力してください')
    return { valid: false, errors }
  }

  // Empty / whitespace-only → treat as "not entered", skip
  const trimmed = raw.trim()
  if (trimmed === '') {
    return { valid: true, errors }
  }

  // Pattern check: digits only, 1-10 chars
  if (!/^[0-9]{1,10}$/.test(trimmed)) {
    errors.push('グリーンサイト企業コードは半角数字1〜10桁で入力してください')
    return { valid: false, errors }
  }

  return { valid: true, errors }
}

// ── Metadata builder ─────────────────────────────────────────────────────

export function buildGreensiteMetadata(
  formData: Record<string, unknown>,
): GreensiteBadgeMetadata {
  const raw = formData.greensiteCompanyCode as string | undefined
  const trimmed = typeof raw === 'string' ? raw.trim() : ''

  const metadata: GreensiteBadgeMetadata = {
    verificationMethod: 'manual_review',
  }

  if (trimmed) {
    metadata.greensiteCompanyCode = trimmed
  }

  return metadata
}
