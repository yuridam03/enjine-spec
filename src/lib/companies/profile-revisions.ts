import {
  formatCompanyAddress,
  formatCompanyContactInfo,
  parseLegacyAddressFallback,
  parseLegacyContactInfo,
} from '@/lib/companies/contact-address'
import type { CompanyResponse, CompanyRow } from '@/lib/companies/helpers'

export const COMPANY_PROFILE_REVISION_STATUSES = [
  'pending_review',
  'approved',
  'rejected',
] as const

export type CompanyProfileRevisionStatus =
  (typeof COMPANY_PROFILE_REVISION_STATUSES)[number]

export type CompanyProfileRevisionField =
  | 'name'
  | 'postalCode'
  | 'prefecture'
  | 'city'
  | 'streetAddress'
  | 'building'
  | 'contactPhone'
  | 'contactEmail'
  | 'contactPerson'
  | 'contactNotes'
  | 'constructionLicenseNumber'
  | 'invoiceRegistrationNumber'
  | 'websiteUrl'
  | 'instagramUrl'
  | 'xUrl'
  | 'facebookUrl'
  | 'capitalAmount'
  | 'foundedYear'
  | 'employeeCount'
  | 'serviceAreaPrefectures'
  | 'businessCategoryLargeCodes'
  | 'businessCategorySmallCodes'
  | 'specialties'
  | 'strengths'

export interface CompanyProfileSnapshot {
  name: string
  address: string
  postalCode: string | null
  prefecture: string | null
  city: string | null
  streetAddress: string | null
  building: string | null
  contactInfo: string
  contactPhone: string | null
  contactEmail: string | null
  contactPerson: string | null
  contactNotes: string | null
  constructionLicenseNumber: string | null
  invoiceRegistrationNumber: string | null
  websiteUrl: string | null
  instagramUrl: string | null
  xUrl: string | null
  facebookUrl: string | null
  capitalAmount: number | null
  foundedYear: number | null
  employeeCount: number | null
  serviceAreaPrefectures: string[]
  businessCategoryLargeCodes: string[]
  businessCategorySmallCodes: string[]
  specialties: string | null
  strengths: string | null
}

export interface CompanyProfileRevisionDiffItem {
  field: CompanyProfileRevisionField
  label: string
  oldValue: string | null
  newValue: string | null
}

export interface CompanyProfileRevisionRow {
  id: string
  company_id: string
  requested_by_user_id: string
  status: CompanyProfileRevisionStatus
  changed_fields: string[] | null
  diff_json: unknown
  proposed_profile_json: unknown
  revision_version: number
  overlay_dismissed_at: string | null
  editable_snapshot_version: string
  profile_base_hash: string
  reviewed_by_admin_id: string | null
  reviewed_at: string | null
  rejection_reason: string | null
  created_at: string
  updated_at: string
}

export interface CompanyProfileRevisionSummary {
  id: string
  status: CompanyProfileRevisionStatus
  changedFields: CompanyProfileRevisionField[]
  diff: CompanyProfileRevisionDiffItem[]
  requestedByUserId: string
  submittedAt: string
  reviewedAt: string | null
  rejectionReason: string | null
  editableSnapshotVersion: string
  revisionVersion: number
}

const FIELD_LABELS: Record<CompanyProfileRevisionField, string> = {
  name: '企業名',
  postalCode: '郵便番号',
  prefecture: '都道府県',
  city: '市区町村',
  streetAddress: '町名・番地',
  building: '建物名',
  contactPhone: '電話番号',
  contactEmail: 'メールアドレス',
  contactPerson: '登録者名',
  contactNotes: '連絡メモ',
  constructionLicenseNumber: '建設業許可番号',
  invoiceRegistrationNumber: '適格請求書発行事業者登録番号',
  websiteUrl: 'ホームページ',
  instagramUrl: 'Instagram',
  xUrl: 'X',
  facebookUrl: 'Facebook',
  capitalAmount: '資本金',
  foundedYear: '設立年',
  employeeCount: '従業員数',
  serviceAreaPrefectures: '対応可能エリア',
  businessCategoryLargeCodes: '対応業種（大カテゴリ）',
  businessCategorySmallCodes: '対応業種（小カテゴリ）',
  specialties: '得意分野',
  strengths: '強み・こだわり',
}

/** これらの項目に差分があるときのみ会社プロフィールの再審査（revision）を起こす（建物名は含めない） */
export const COMPANY_PROFILE_REVISION_TRIGGER_FIELDS: ReadonlySet<CompanyProfileRevisionField> =
  new Set([
    'name',
    'postalCode',
    'prefecture',
    'city',
    'streetAddress',
    'contactPhone',
    'contactEmail',
    'contactPerson',
  ])

export function diffRequiresProfileRevisionReview(
  diff: CompanyProfileRevisionDiffItem[],
): boolean {
  return diff.some((item) => COMPANY_PROFILE_REVISION_TRIGGER_FIELDS.has(item.field))
}

const DIFF_FIELDS: CompanyProfileRevisionField[] = [
  'name',
  'postalCode',
  'prefecture',
  'city',
  'streetAddress',
  'building',
  'contactPhone',
  'contactEmail',
  'contactPerson',
  'contactNotes',
  'constructionLicenseNumber',
  'invoiceRegistrationNumber',
  'websiteUrl',
  'instagramUrl',
  'xUrl',
  'facebookUrl',
  'capitalAmount',
  'foundedYear',
  'employeeCount',
  'serviceAreaPrefectures',
  'businessCategoryLargeCodes',
  'businessCategorySmallCodes',
  'specialties',
  'strengths',
]

function normalizeString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, 'ja'))
}

function formatDiffValue(value: CompanyProfileSnapshot[CompanyProfileRevisionField]): string | null {
  if (typeof value === 'number') {
    return value.toLocaleString('ja-JP')
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.join('、') : null
  }

  return normalizeString(value)
}

export function buildCompanyProfileSnapshotFromRow(
  row: Pick<
    CompanyRow,
    | 'name'
    | 'address'
    | 'postal_code'
    | 'prefecture'
    | 'city'
    | 'street_address'
    | 'building'
    | 'contact_info'
    | 'contact_phone'
    | 'contact_email'
    | 'contact_person'
    | 'contact_notes'
    | 'construction_license_number'
    | 'invoice_registration_number'
    | 'website_url'
    | 'instagram_url'
    | 'x_url'
    | 'facebook_url'
    | 'capital_amount'
    | 'founded_year'
    | 'employee_count'
    | 'service_area_prefectures'
    | 'business_category_large_codes'
    | 'business_category_small_codes'
    | 'specialties'
    | 'strengths'
  >,
): CompanyProfileSnapshot {
  const fallbackAddress = parseLegacyAddressFallback(row.address, row.prefecture ?? null)
  const fallbackContact = parseLegacyContactInfo(row.contact_info)

  const snapshot: CompanyProfileSnapshot = {
    name: row.name,
    address: formatCompanyAddress(
      {
        postalCode: row.postal_code ?? fallbackAddress.postalCode,
        prefecture: row.prefecture ?? fallbackAddress.prefecture,
        city: row.city ?? fallbackAddress.city,
        streetAddress: row.street_address ?? fallbackAddress.streetAddress,
        building: row.building ?? fallbackAddress.building,
      },
      row.address,
    ),
    postalCode: normalizeString(row.postal_code),
    prefecture: normalizeString(row.prefecture),
    city: normalizeString(row.city) ?? normalizeString(fallbackAddress.city),
    streetAddress:
      normalizeString(row.street_address) ?? normalizeString(fallbackAddress.streetAddress),
    building: normalizeString(row.building) ?? normalizeString(fallbackAddress.building),
    contactInfo: formatCompanyContactInfo(
      {
        contactPhone: row.contact_phone ?? fallbackContact.contactPhone,
        contactEmail: row.contact_email ?? fallbackContact.contactEmail,
        contactPerson: row.contact_person ?? fallbackContact.contactPerson,
        contactNotes: row.contact_notes ?? fallbackContact.contactNotes,
      },
      row.contact_info,
    ),
    contactPhone: normalizeString(row.contact_phone) ?? normalizeString(fallbackContact.contactPhone),
    contactEmail: normalizeString(row.contact_email) ?? normalizeString(fallbackContact.contactEmail),
    contactPerson:
      normalizeString(row.contact_person) ?? normalizeString(fallbackContact.contactPerson),
    contactNotes: normalizeString(row.contact_notes) ?? normalizeString(fallbackContact.contactNotes),
    constructionLicenseNumber: normalizeString(row.construction_license_number),
    invoiceRegistrationNumber: normalizeString(row.invoice_registration_number),
    websiteUrl: normalizeString(row.website_url),
    instagramUrl: normalizeString(row.instagram_url),
    xUrl: normalizeString(row.x_url),
    facebookUrl: normalizeString(row.facebook_url),
    capitalAmount: normalizeNullableNumber(row.capital_amount),
    foundedYear: normalizeNullableNumber(row.founded_year),
    employeeCount: normalizeNullableNumber(row.employee_count),
    serviceAreaPrefectures: normalizeStringArray(row.service_area_prefectures),
    businessCategoryLargeCodes: normalizeStringArray(row.business_category_large_codes),
    businessCategorySmallCodes: normalizeStringArray(row.business_category_small_codes),
    specialties: normalizeString(row.specialties),
    strengths: normalizeString(row.strengths),
  }

  return snapshot
}

export function normalizeCompanyProfileSnapshot(value: unknown): CompanyProfileSnapshot {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

  const postalCode = normalizeString(raw.postalCode)
  const prefecture = normalizeString(raw.prefecture)
  const city = normalizeString(raw.city)
  const streetAddress = normalizeString(raw.streetAddress)
  const building = normalizeString(raw.building)
  const contactPhone = normalizeString(raw.contactPhone)
  const contactEmail = normalizeString(raw.contactEmail)
  const contactPerson = normalizeString(raw.contactPerson)
  const contactNotes = normalizeString(raw.contactNotes)

  return {
    name: normalizeString(raw.name) ?? '',
    address:
      normalizeString(raw.address) ??
      formatCompanyAddress({ postalCode, prefecture, city, streetAddress, building }),
    postalCode,
    prefecture,
    city,
    streetAddress,
    building,
    contactInfo:
      normalizeString(raw.contactInfo) ??
      formatCompanyContactInfo({
        contactPhone,
        contactEmail,
        contactPerson,
        contactNotes,
      }),
    contactPhone,
    contactEmail,
    contactPerson,
    contactNotes,
    constructionLicenseNumber: normalizeString(raw.constructionLicenseNumber),
    invoiceRegistrationNumber: normalizeString(raw.invoiceRegistrationNumber),
    websiteUrl: normalizeString(raw.websiteUrl),
    instagramUrl: normalizeString(raw.instagramUrl),
    xUrl: normalizeString(raw.xUrl),
    facebookUrl: normalizeString(raw.facebookUrl),
    capitalAmount: normalizeNullableNumber(raw.capitalAmount),
    foundedYear: normalizeNullableNumber(raw.foundedYear),
    employeeCount: normalizeNullableNumber(raw.employeeCount),
    serviceAreaPrefectures: normalizeStringArray(raw.serviceAreaPrefectures),
    businessCategoryLargeCodes: normalizeStringArray(raw.businessCategoryLargeCodes),
    businessCategorySmallCodes: normalizeStringArray(raw.businessCategorySmallCodes),
    specialties: normalizeString(raw.specialties),
    strengths: normalizeString(raw.strengths),
  }
}

export function buildCompanyProfileUpdateFromSnapshot(snapshot: CompanyProfileSnapshot) {
  return {
    name: snapshot.name,
    address: snapshot.address,
    postal_code: snapshot.postalCode,
    prefecture: snapshot.prefecture,
    city: snapshot.city,
    street_address: snapshot.streetAddress,
    building: snapshot.building,
    contact_info: snapshot.contactInfo,
    contact_phone: snapshot.contactPhone,
    contact_email: snapshot.contactEmail,
    contact_person: snapshot.contactPerson,
    contact_notes: snapshot.contactNotes,
    construction_license_number: snapshot.constructionLicenseNumber,
    invoice_registration_number: snapshot.invoiceRegistrationNumber,
    website_url: snapshot.websiteUrl,
    instagram_url: snapshot.instagramUrl,
    x_url: snapshot.xUrl,
    facebook_url: snapshot.facebookUrl,
    capital_amount: snapshot.capitalAmount,
    founded_year: snapshot.foundedYear,
    employee_count: snapshot.employeeCount,
    service_area_prefectures: snapshot.serviceAreaPrefectures,
    business_category_large_codes: snapshot.businessCategoryLargeCodes,
    business_category_small_codes: snapshot.businessCategorySmallCodes,
    specialties: snapshot.specialties,
    strengths: snapshot.strengths,
  }
}

export function applyCompanyProfileSnapshotToResponse(
  company: CompanyResponse,
  snapshot: CompanyProfileSnapshot,
): CompanyResponse {
  return {
    ...company,
    name: snapshot.name,
    address: snapshot.address,
    contactInfo: snapshot.contactInfo,
    postalCode: snapshot.postalCode,
    prefecture: snapshot.prefecture,
    city: snapshot.city,
    streetAddress: snapshot.streetAddress,
    building: snapshot.building,
    contactPhone: snapshot.contactPhone,
    contactEmail: snapshot.contactEmail,
    contactPerson: snapshot.contactPerson,
    contactNotes: snapshot.contactNotes,
    constructionLicenseNumber: snapshot.constructionLicenseNumber,
    invoiceRegistrationNumber: snapshot.invoiceRegistrationNumber,
    websiteUrl: snapshot.websiteUrl,
    instagramUrl: snapshot.instagramUrl,
    xUrl: snapshot.xUrl,
    facebookUrl: snapshot.facebookUrl,
    capitalAmount: snapshot.capitalAmount,
    foundedYear: snapshot.foundedYear,
    employeeCount: snapshot.employeeCount,
    serviceAreaPrefectures: snapshot.serviceAreaPrefectures,
    businessCategoryLargeCodes: snapshot.businessCategoryLargeCodes,
    businessCategorySmallCodes: snapshot.businessCategorySmallCodes,
    specialties: snapshot.specialties,
    strengths: snapshot.strengths,
  }
}

export function buildCompanyProfileDiff(
  approved: CompanyProfileSnapshot,
  proposed: CompanyProfileSnapshot,
): CompanyProfileRevisionDiffItem[] {
  return DIFF_FIELDS.flatMap((field) => {
    const oldValue = formatDiffValue(approved[field])
    const newValue = formatDiffValue(proposed[field])

    if (oldValue === newValue) {
      return []
    }

    return [
      {
        field,
        label: FIELD_LABELS[field],
        oldValue,
        newValue,
      },
    ]
  })
}

export function buildCompanySnapshotVersion(profileBaseHash: string | null | undefined): string {
  return `company:${profileBaseHash ?? ''}`
}

export function buildRevisionSnapshotVersion(revisionId: string, revisionVersion: number): string {
  return `revision:${revisionId}:${revisionVersion}`
}

export function isCompanyProfileRevisionStatus(
  value: unknown,
): value is CompanyProfileRevisionStatus {
  return COMPANY_PROFILE_REVISION_STATUSES.includes(
    value as CompanyProfileRevisionStatus,
  )
}

export function buildCompanyProfileRevisionSummary(
  row: CompanyProfileRevisionRow,
): CompanyProfileRevisionSummary {
  const diff = Array.isArray(row.diff_json)
    ? (row.diff_json as CompanyProfileRevisionDiffItem[])
    : buildCompanyProfileDiff(
        normalizeCompanyProfileSnapshot({}),
        normalizeCompanyProfileSnapshot(row.proposed_profile_json),
      )

  return {
    id: row.id,
    status: row.status,
    changedFields: diff.map((item) => item.field),
    diff,
    requestedByUserId: row.requested_by_user_id,
    submittedAt: row.created_at,
    reviewedAt: row.reviewed_at,
    rejectionReason: row.rejection_reason,
    editableSnapshotVersion: row.editable_snapshot_version,
    revisionVersion: row.revision_version,
  }
}
