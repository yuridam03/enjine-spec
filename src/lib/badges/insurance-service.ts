/**
 * Insurance badge business logic
 *
 * - Admin verification link generation (nenkin.go.jp / mhlw.go.jp)
 * - Metadata schema for corporate / sole_proprietor
 * - Future API integration interface
 */

// ── Insurance types ──────────────────────────────────────────────────────

export type InsuranceType =
  | 'pension'       // 厚生年金保険
  | 'health'        // 健康保険
  | 'workers_comp'  // 労災保険
  | 'employment'    // 雇用保険

export const INSURANCE_TYPE_LABELS: Record<InsuranceType, string> = {
  pension: '厚生年金保険',
  health: '健康保険',
  workers_comp: '労災保険',
  employment: '雇用保険',
}

// ── Metadata ─────────────────────────────────────────────────────────────

export interface InsuranceMetadata {
  verificationType: 'corporate' | 'sole_proprietor'
  verifiedInsuranceTypes: InsuranceType[]

  // Corporate
  corporateNumber?: string
  businessName?: string
  pensionApplicationDate?: string
  pensionOfficeSymbol?: string
  laborInsuranceNumber?: string

  // Sole proprietor
  organizationName?: string
  insuranceNumber?: string
  coveragePeriodStart?: string
  coveragePeriodEnd?: string
}

// ── Verification links ───────────────────────────────────────────────────

export interface VerificationLink {
  label: string
  url: string
  description: string
  targetInsuranceTypes: InsuranceType[]
}

export function generateVerificationLinks(
  formData: Record<string, unknown>,
): VerificationLink[] {
  const corporateNumber = (formData.corporateNumber as string) ?? ''
  const businessName = (formData.businessName as string) ?? ''

  return [
    {
      label: '厚生年金・健康保険 適用事業所検索（日本年金機構）',
      url: 'https://www2.nenkin.go.jp/do/search_section/',
      description: `法人番号「${corporateNumber}」または事業所名「${businessName}」で検索してください`,
      targetInsuranceTypes: ['pension', 'health'],
    },
    {
      label: '労働保険 適用事業場検索（厚生労働省）',
      url: 'https://chosyu-web.mhlw.go.jp/LIC_D/',
      description: `法人番号「${corporateNumber}」で検索してください`,
      targetInsuranceTypes: ['workers_comp', 'employment'],
    },
  ]
}

// ── Metadata builder ─────────────────────────────────────────────────────

export function buildInsuranceMetadata(
  formData: Record<string, unknown>,
  verificationType: 'corporate' | 'sole_proprietor',
  verifiedInsuranceTypes: InsuranceType[],
): InsuranceMetadata {
  if (verificationType === 'corporate') {
    return {
      verificationType,
      verifiedInsuranceTypes,
      corporateNumber: formData.corporateNumber as string | undefined,
      businessName: formData.businessName as string | undefined,
      pensionOfficeSymbol: formData.pensionNumber as string | undefined,
      laborInsuranceNumber: formData.laborInsuranceNumber as string | undefined,
    }
  }
  return {
    verificationType,
    verifiedInsuranceTypes,
    organizationName: formData.organizationName as string | undefined,
    insuranceNumber: formData.insuranceNumber as string | undefined,
    coveragePeriodStart: formData.coveragePeriodStart as string | undefined,
    coveragePeriodEnd: formData.coveragePeriodEnd as string | undefined,
  }
}

// ── Expiration ────────────────────────────────────────────────────────────

/** Default badge validity for corporate (annual re-verification) */
export const INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS = 365

/**
 * Calculate days from now until coveragePeriodEnd.
 * Used for sole_proprietor badges where expiry = certificate end date.
 * Returns 0 if the date is in the past.
 */
export function calculateExpiresInDays(coveragePeriodEnd: string): number {
  const endDate = new Date(coveragePeriodEnd)
  const now = new Date()
  const diffMs = endDate.getTime() - now.getTime()
  if (diffMs <= 0) return 0
  return Math.ceil(diffMs / 86400000)
}

// ── Future API stub ──────────────────────────────────────────────────────

export interface InsuranceApiResult {
  found: boolean
  insuranceTypes: InsuranceType[]
  applicationDate?: string
  businessName?: string
}

/**
 * Stub for future government API integration.
 * Returns null (= manual verification required).
 */
export async function verifyByApi(
  _corporateNumber: string,
): Promise<InsuranceApiResult | null> {
  return null
}
