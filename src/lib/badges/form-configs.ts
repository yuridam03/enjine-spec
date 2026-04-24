import type { BadgeFormConfig } from '@/components/badges/BadgeApplicationForm'
import type { NewBadgeType } from '@/types/domain'
import { constructionLicenseBadgeConfig } from './construction-license'
import {
  INSURANCE_CORPORATE_CONFIG,
  INSURANCE_SOLE_PROPRIETOR_CONFIG,
} from './insurance-configs'
import {
  CCUS_BADGE_FORM_CONFIG,
  CCUS_BADGE_EXPIRES_DAYS,
  CCUS_REVIEW_GUIDANCE,
  buildCcusMetadata,
} from './ccus-config'
import {
  GREENSITE_BADGE_FORM_CONFIG,
  GREENSITE_BADGE_EXPIRES_DAYS,
  GREENSITE_REVIEW_GUIDANCE,
  buildGreensiteMetadata,
} from './greensite-config'
import type { ReviewGuidance } from './ccus-config'

// ── BadgeTypeConfig registry ─────────────────────────────────────────────

export type { ReviewGuidance }

export interface BadgeTypeConfig {
  formConfig: BadgeFormConfig
  expiresInDays: number | null // null = no expiration
  buildMetadata?: (formData: Record<string, unknown>) => Record<string, unknown>
  reviewGuidance?: ReviewGuidance
}

export const BADGE_TYPE_CONFIGS: Partial<Record<NewBadgeType, BadgeTypeConfig>> = {
  ccus: {
    formConfig: CCUS_BADGE_FORM_CONFIG,
    expiresInDays: CCUS_BADGE_EXPIRES_DAYS,
    buildMetadata: buildCcusMetadata,
    reviewGuidance: CCUS_REVIEW_GUIDANCE,
  },
  greensite: {
    formConfig: GREENSITE_BADGE_FORM_CONFIG,
    expiresInDays: GREENSITE_BADGE_EXPIRES_DAYS,
    buildMetadata: buildGreensiteMetadata,
    reviewGuidance: GREENSITE_REVIEW_GUIDANCE,
  },
}

// ── Form configs ─────────────────────────────────────────────────────────

/**
 * Default form configs for badge applications.
 * Note: insurance uses INSURANCE_CORPORATE_CONFIG / INSURANCE_SOLE_PROPRIETOR_CONFIG
 * via getInsuranceFormConfig(). The entry below is the corporate default for generic lookup.
 */
export const BADGE_FORM_CONFIGS: Record<NewBadgeType, BadgeFormConfig> = {
  corporate: {
    badgeType: 'corporate',
    title: '法人確認バッジの申請',
    description:
      '国税庁の法人番号公表サイトを使い、法人番号を自動照合します。' +
      '法人名・所在地が一致すれば即時バッジが付与されます。',
    fields: [
      {
        name: 'corporateNumber',
        label: '法人番号',
        type: 'text',
        required: true,
        placeholder: '1234567890123',
        helpText: '13桁の数字を入力してください。国税庁の法人番号公表サイトで確認できます。',
      },
    ],
    documentUpload: {
      enabled: false,
      maxFiles: 0,
      acceptedTypes: [],
      instructions: '',
    },
  },
  construction_license: constructionLicenseBadgeConfig,
  insurance: INSURANCE_CORPORATE_CONFIG,
  ccus: CCUS_BADGE_FORM_CONFIG,
  greensite: GREENSITE_BADGE_FORM_CONFIG,
}

// ── Insurance config helpers ─────────────────────────────────────────────

export { INSURANCE_CORPORATE_CONFIG, INSURANCE_SOLE_PROPRIETOR_CONFIG }

/**
 * Insurance has 2 form paths (corporate / sole_proprietor).
 * Use this helper in the InsuranceForm component.
 */
export function getInsuranceFormConfig(isSoleProprietor: boolean): BadgeFormConfig {
  return isSoleProprietor
    ? INSURANCE_SOLE_PROPRIETOR_CONFIG
    : INSURANCE_CORPORATE_CONFIG
}
