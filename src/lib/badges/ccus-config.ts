/**
 * CCUS (建設キャリアアップシステム) badge configuration
 *
 * - Form config for badge application
 * - Review guidance for admin manual review
 * - Metadata type and builder
 */

import type { BadgeFormConfig } from '@/components/badges/BadgeApplicationForm'

// ── Metadata ─────────────────────────────────────────────────────────────

export interface CcusBadgeMetadata {
  ccusBusinessId?: string
  documentType: 'card_photo' | 'registration_screenshot' | 'both'
  verificationMethod: 'manual_review'
  [key: string]: unknown
}

// ── Form config ──────────────────────────────────────────────────────────

export const CCUS_BADGE_FORM_CONFIG: BadgeFormConfig = {
  badgeType: 'ccus',
  title: 'CCUS登録確認バッジの申請',
  description:
    '建設キャリアアップシステム（CCUS）に登録済みであることを確認するバッジです。' +
    'CCUS技能者カードの写真、または事業者登録画面のスクリーンショットをアップロードしてください。',
  fields: [
    {
      name: 'ccusBusinessId',
      label: 'CCUS事業者ID',
      type: 'text',
      placeholder: '例: 12345678901234',
      required: false,
      helpText:
        '事業者IDがわかる場合は入力してください。審査の照合に使用します。入力は任意です。',
    },
    {
      name: 'documentType',
      label: '提出書類の種類',
      type: 'select',
      required: true,
      options: [
        { value: 'card_photo', label: 'CCUS技能者カードの写真' },
        { value: 'registration_screenshot', label: '事業者登録画面のスクリーンショット' },
        { value: 'both', label: '両方' },
      ],
      helpText: 'アップロードする書類の種類を選択してください。',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions:
      '以下のいずれかをアップロードしてください（最大3枚）:\n' +
      '• CCUS技能者カードの写真（表面・裏面）\n' +
      '• CCUS事業者登録画面のスクリーンショット\n\n' +
      'カード番号と事業者名が鮮明に読み取れるようにしてください。',
  },
}

// ── Review guidance ──────────────────────────────────────────────────────

export interface ReviewGuidance {
  title: string
  checkpoints: string[]
}

export const CCUS_REVIEW_GUIDANCE: ReviewGuidance = {
  title: 'CCUS登録確認バッジ — 審査チェックリスト',
  checkpoints: [
    'カード写真またはスクショが鮮明で読み取り可能か',
    'カードまたは画面に表示されている事業者名が申請企業と一致するか',
    'CCUS事業者ID（入力されている場合）がカード/画面の情報と一致するか',
    'カードの有効期限が切れていないか（期限が表示されている場合）',
    '画像の加工・改ざんの形跡がないか',
  ],
}

// ── Rejection presets ────────────────────────────────────────────────────

export const CCUS_REJECTION_PRESETS = [
  'カード写真/スクショが不鮮明で読み取れません。鮮明な画像を再アップロードしてください',
  '事業者名が申請企業と一致しません',
  'CCUS事業者IDがカード/画面の情報と一致しません',
  'カードの有効期限が切れています',
  '画像の加工・改ざんの疑いがあります',
]

// ── Expiration ────────────────────────────────────────────────────────────

export const CCUS_BADGE_EXPIRES_DAYS = 365

// ── Metadata builder ─────────────────────────────────────────────────────

export function buildCcusMetadata(
  formData: Record<string, unknown>,
): CcusBadgeMetadata {
  const ccusBusinessId = formData.ccusBusinessId as string | undefined
  const documentType = (formData.documentType as CcusBadgeMetadata['documentType']) ?? 'card_photo'

  const metadata: CcusBadgeMetadata = {
    documentType,
    verificationMethod: 'manual_review',
  }

  if (ccusBusinessId) {
    metadata.ccusBusinessId = ccusBusinessId
  }

  return metadata
}
