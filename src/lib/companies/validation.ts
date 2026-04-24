import {
  deriveStructuredCompanyFields,
  formatCompanyAddress,
  formatCompanyContactInfo,
  normalizePostalCode,
  normalizePrefecture,
  normalizeCity,
  normalizeStreetAddress,
  normalizeBuilding,
  normalizeContactPhone,
  normalizeContactEmail,
  normalizeContactPerson,
  normalizeContactNotes,
} from '@/lib/companies/contact-address'
import {
  BUSINESS_CATEGORY_SMALL_TO_LARGE,
  isBusinessCategoryLargeCode,
  isBusinessCategorySmallCode,
} from '@/lib/companies/business-categories'
import { AREA_VALUES } from '@/lib/constants/areas'
import type { CompanyProfileSnapshot } from '@/lib/companies/profile-revisions'

export interface CreateCompanyInput {
  name: string
  address: string
  contactInfo: string
  postalCode: string | null
  prefecture: string | null
  city: string | null
  streetAddress: string | null
  building: string | null
  contactPhone: string | null
  contactEmail: string | null
  contactPerson: string | null
  contactNotes: string | null
  constructionLicenseNumber?: string
  strengths?: string
  specialties?: string
  referralCode?: string
}

export interface UpdateCompanyInput {
  name?: string
  address?: string
  contactInfo?: string
  postalCode?: string | null
  prefecture?: string | null
  city?: string | null
  streetAddress?: string | null
  building?: string | null
  contactPhone?: string | null
  contactEmail?: string | null
  contactPerson?: string | null
  contactNotes?: string | null
  constructionLicenseNumber?: string | null
  websiteUrl?: string | null
  instagramUrl?: string | null
  xUrl?: string | null
  facebookUrl?: string | null
  capitalAmount?: number | null
  foundedYear?: number | null
  employeeCount?: number | null
  serviceAreaPrefectures?: string[]
  businessCategoryLargeCodes?: string[]
  businessCategorySmallCodes?: string[]
  strengths?: string | null
  specialties?: string | null
  invoiceRegistrationNumber?: string | null
}

export interface ValidationFailure {
  error: string
  details?: Record<string, string>
}

const INVOICE_REGISTRATION_NUMBER_REGEX = /^T\d{13}$/

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function trimIfString(value: unknown): string | null | undefined {
  if (value === null) return null
  if (value === undefined) return undefined
  if (typeof value !== 'string') return undefined
  return value.trim()
}

function validateString(
  value: unknown,
  fieldName: string,
  minLen: number,
  maxLen: number
): string | { error: string } {
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a string` }
  }
  const trimmed = value.trim()
  if (trimmed.length < minLen) {
    return { error: `${fieldName} is required` }
  }
  if (trimmed.length > maxLen) {
    return { error: `${fieldName} must be ${maxLen} characters or less` }
  }
  return trimmed
}

function validateOptionalString(
  value: unknown,
  fieldName: string,
  maxLen: number
): string | null | undefined | { error: string } {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a string` }
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length > maxLen) {
    return { error: `${fieldName} must be ${maxLen} characters or less` }
  }
  return trimmed
}

function validateOptionalUrl(
  value: unknown,
  fieldName: string
): string | null | undefined | { error: string } {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a string` }
  }

  const trimmed = value.trim()
  if (trimmed.length === 0) return null

  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { error: `${fieldName} must start with http:// or https://` }
    }
    return trimmed
  } catch {
    return { error: `${fieldName} must be a valid URL` }
  }
}

function validateOptionalInteger(
  value: unknown,
  fieldName: string,
  options: { min?: number; max?: number } = {}
): number | null | undefined | { error: string } {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { error: `${fieldName} must be an integer` }
  }
  if (options.min !== undefined && value < options.min) {
    return { error: `${fieldName} must be ${options.min} or greater` }
  }
  if (options.max !== undefined && value > options.max) {
    return { error: `${fieldName} must be ${options.max} or less` }
  }
  return value
}

function validateStringArray(
  value: unknown,
  fieldName: string,
  validator: (entry: string) => boolean
): string[] | undefined | { error: string } {
  if (value === undefined) return undefined
  if (value === null) return []
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array of strings` }
  }

  const normalized: string[] = []
  const seen = new Set<string>()

  for (const item of value) {
    if (typeof item !== 'string') {
      return { error: `${fieldName} must be an array of strings` }
    }
    const trimmed = item.trim()
    if (!trimmed) continue
    if (!validator(trimmed)) {
      return { error: `${fieldName} contains an invalid value` }
    }
    if (seen.has(trimmed)) continue
    seen.add(trimmed)
    normalized.push(trimmed)
  }

  return normalized
}

function validateNormalizedField<T>(
  value: unknown,
  fieldName: string,
  normalizer: (value: unknown) => T | null
): T | null | undefined | { error: string } {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a string` }
  }
  return normalizer(value)
}

function isValidationError(value: unknown): value is { error: string } {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'error' in value &&
      typeof (value as { error?: unknown }).error === 'string'
  )
}

export function buildRequiredStructuredAddressDetails(address: {
  prefecture: string | null
  city: string | null
  streetAddress: string | null
}): Record<string, string> | null {
  const details: Record<string, string> = {}

  if (!address.prefecture) {
    details.prefecture = '都道府県を入力してください'
  }
  if (!address.city) {
    details.city = '市区町村を入力してください'
  }
  if (!address.streetAddress) {
    details.streetAddress = '町名・番地を入力してください'
  }

  return Object.keys(details).length > 0 ? details : null
}

export function validateCreateCompanyInput(
  body: unknown
): CreateCompanyInput | ValidationFailure {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>

  const name = validateString(b.name, 'name', 1, 200)
  if (typeof name === 'object') return name

  const address = validateString(b.address, 'address', 1, 500)
  if (typeof address === 'object') return address

  const contactInfo = validateString(b.contactInfo, 'contactInfo', 1, 500)
  if (typeof contactInfo === 'object') return contactInfo

  const structured = deriveStructuredCompanyFields({
    address,
    contactInfo,
    postalCode: b.postalCode as string | undefined,
    prefecture: b.prefecture as string | undefined,
    city: b.city as string | undefined,
    streetAddress: b.streetAddress as string | undefined,
    building: b.building as string | undefined,
    contactPhone: b.contactPhone as string | undefined,
    contactEmail: b.contactEmail as string | undefined,
    contactPerson: b.contactPerson as string | undefined,
    contactNotes: b.contactNotes as string | undefined,
  })

  const hasExplicitStructuredAddress =
    b.postalCode !== undefined ||
    b.prefecture !== undefined ||
    b.city !== undefined ||
    b.streetAddress !== undefined ||
    b.building !== undefined

  const hasExplicitStructuredContact =
    b.contactPhone !== undefined ||
    b.contactEmail !== undefined ||
    b.contactPerson !== undefined ||
    b.contactNotes !== undefined

  const result: CreateCompanyInput = {
    name,
    address: hasExplicitStructuredAddress
      ? formatCompanyAddress(structured, address)
      : address,
    contactInfo: hasExplicitStructuredContact
      ? formatCompanyContactInfo(structured, contactInfo)
      : contactInfo,
    ...structured,
  }

  if (hasExplicitStructuredAddress) {
    const details = buildRequiredStructuredAddressDetails({
      prefecture: result.prefecture,
      city: result.city,
      streetAddress: result.streetAddress,
    })
    if (details) {
      return {
        error: 'Structured address is incomplete',
        details,
      }
    }
  }

  const license = validateOptionalString(
    b.constructionLicenseNumber,
    'constructionLicenseNumber',
    50
  )
  if (license !== null && typeof license === 'object' && license !== undefined) return license
  if (typeof license === 'string') result.constructionLicenseNumber = license

  const strengths = validateOptionalString(b.strengths, 'strengths', 2000)
  if (strengths !== null && typeof strengths === 'object' && strengths !== undefined)
    return strengths
  if (typeof strengths === 'string') result.strengths = strengths

  const specialties = validateOptionalString(b.specialties, 'specialties', 2000)
  if (specialties !== null && typeof specialties === 'object' && specialties !== undefined)
    return specialties
  if (typeof specialties === 'string') result.specialties = specialties

  const referralCodeVal = validateOptionalString(b.referralCode, 'referralCode', 20)
  if (referralCodeVal !== null && typeof referralCodeVal === 'object' && referralCodeVal !== undefined)
    return referralCodeVal
  if (typeof referralCodeVal === 'string') result.referralCode = referralCodeVal

  return result
}

export function validateUpdateCompanyInput(
  body: unknown
): UpdateCompanyInput | ValidationFailure {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>
  const result: UpdateCompanyInput = {}
  let hasField = false

  // name: string (non-empty if provided)
  if (b.name !== undefined) {
    const name = validateString(b.name, 'name', 1, 200)
    if (typeof name === 'object') return name
    result.name = name
    hasField = true
  }

  // address: string (non-empty if provided)
  if (b.address !== undefined) {
    const address = validateString(b.address, 'address', 1, 500)
    if (typeof address === 'object') return address
    result.address = address
    hasField = true
  }

  // contactInfo: string (non-empty if provided)
  if (b.contactInfo !== undefined) {
    const contactInfo = validateString(b.contactInfo, 'contactInfo', 1, 500)
    if (typeof contactInfo === 'object') return contactInfo
    result.contactInfo = contactInfo
    hasField = true
  }

  const websiteUrl = validateOptionalUrl(b.websiteUrl, 'websiteUrl')
  if (isValidationError(websiteUrl)) return websiteUrl
  if (websiteUrl !== undefined) {
    result.websiteUrl = websiteUrl
    hasField = true
  }

  const instagramUrl = validateOptionalUrl(b.instagramUrl, 'instagramUrl')
  if (isValidationError(instagramUrl)) return instagramUrl
  if (instagramUrl !== undefined) {
    result.instagramUrl = instagramUrl
    hasField = true
  }

  const xUrl = validateOptionalUrl(b.xUrl, 'xUrl')
  if (isValidationError(xUrl)) return xUrl
  if (xUrl !== undefined) {
    result.xUrl = xUrl
    hasField = true
  }

  const facebookUrl = validateOptionalUrl(b.facebookUrl, 'facebookUrl')
  if (isValidationError(facebookUrl)) return facebookUrl
  if (facebookUrl !== undefined) {
    result.facebookUrl = facebookUrl
    hasField = true
  }

  const normalizedPostalCode = validateNormalizedField(b.postalCode, 'postalCode', normalizePostalCode)
  if (isValidationError(normalizedPostalCode)) return normalizedPostalCode
  if (normalizedPostalCode !== undefined) {
    result.postalCode = normalizedPostalCode
    hasField = true
  }

  const normalizedPrefecture = validateNormalizedField(b.prefecture, 'prefecture', normalizePrefecture)
  if (isValidationError(normalizedPrefecture)) return normalizedPrefecture
  if (normalizedPrefecture !== undefined) {
    result.prefecture = normalizedPrefecture
    hasField = true
  }

  const normalizedCity = validateNormalizedField(b.city, 'city', normalizeCity)
  if (isValidationError(normalizedCity)) return normalizedCity
  if (normalizedCity !== undefined) {
    result.city = normalizedCity
    hasField = true
  }

  const normalizedStreetAddress = validateNormalizedField(
    b.streetAddress,
    'streetAddress',
    normalizeStreetAddress
  )
  if (isValidationError(normalizedStreetAddress)) {
    return normalizedStreetAddress
  }
  if (normalizedStreetAddress !== undefined) {
    result.streetAddress = normalizedStreetAddress
    hasField = true
  }

  const normalizedBuilding = validateNormalizedField(b.building, 'building', normalizeBuilding)
  if (isValidationError(normalizedBuilding)) return normalizedBuilding
  if (normalizedBuilding !== undefined) {
    result.building = normalizedBuilding
    hasField = true
  }

  const normalizedContactPhone = validateNormalizedField(
    b.contactPhone,
    'contactPhone',
    normalizeContactPhone
  )
  if (isValidationError(normalizedContactPhone)) return normalizedContactPhone
  if (normalizedContactPhone !== undefined) {
    result.contactPhone = normalizedContactPhone
    hasField = true
  }

  const normalizedContactEmail = validateNormalizedField(
    b.contactEmail,
    'contactEmail',
    normalizeContactEmail
  )
  if (isValidationError(normalizedContactEmail)) return normalizedContactEmail
  if (normalizedContactEmail !== undefined) {
    result.contactEmail = normalizedContactEmail
    hasField = true
  }

  const normalizedContactPerson = validateNormalizedField(
    b.contactPerson,
    'contactPerson',
    normalizeContactPerson
  )
  if (isValidationError(normalizedContactPerson)) return normalizedContactPerson
  if (normalizedContactPerson !== undefined) {
    result.contactPerson = normalizedContactPerson
    hasField = true
  }

  const normalizedContactNotes = validateNormalizedField(
    b.contactNotes,
    'contactNotes',
    normalizeContactNotes
  )
  if (isValidationError(normalizedContactNotes)) return normalizedContactNotes
  if (normalizedContactNotes !== undefined) {
    result.contactNotes = normalizedContactNotes
    hasField = true
  }

  const capitalAmount = validateOptionalInteger(b.capitalAmount, 'capitalAmount', { min: 0 })
  if (isValidationError(capitalAmount)) return capitalAmount
  if (capitalAmount !== undefined) {
    result.capitalAmount = capitalAmount
    hasField = true
  }

  const foundedYear = validateOptionalInteger(b.foundedYear, 'foundedYear', {
    min: 1800,
    max: new Date().getFullYear(),
  })
  if (isValidationError(foundedYear)) return foundedYear
  if (foundedYear !== undefined) {
    result.foundedYear = foundedYear
    hasField = true
  }

  const employeeCount = validateOptionalInteger(b.employeeCount, 'employeeCount', { min: 1 })
  if (isValidationError(employeeCount)) return employeeCount
  if (employeeCount !== undefined) {
    result.employeeCount = employeeCount
    hasField = true
  }

  const serviceAreaPrefectures = validateStringArray(
    b.serviceAreaPrefectures,
    'serviceAreaPrefectures',
    (entry) => AREA_VALUES.includes(entry)
  )
  if (isValidationError(serviceAreaPrefectures)) return serviceAreaPrefectures
  if (serviceAreaPrefectures !== undefined) {
    result.serviceAreaPrefectures = serviceAreaPrefectures
    hasField = true
  }

  const businessCategoryLargeCodes = validateStringArray(
    b.businessCategoryLargeCodes,
    'businessCategoryLargeCodes',
    isBusinessCategoryLargeCode
  )
  if (isValidationError(businessCategoryLargeCodes)) return businessCategoryLargeCodes
  if (businessCategoryLargeCodes !== undefined) {
    result.businessCategoryLargeCodes = businessCategoryLargeCodes
    hasField = true
  }

  const businessCategorySmallCodes = validateStringArray(
    b.businessCategorySmallCodes,
    'businessCategorySmallCodes',
    isBusinessCategorySmallCode
  )
  if (isValidationError(businessCategorySmallCodes)) return businessCategorySmallCodes
  if (businessCategorySmallCodes !== undefined) {
    result.businessCategorySmallCodes = businessCategorySmallCodes
    hasField = true
  }

  // constructionLicenseNumber: string | null
  if (b.constructionLicenseNumber !== undefined) {
    const v = validateOptionalString(
      b.constructionLicenseNumber,
      'constructionLicenseNumber',
      50
    )
    if (v !== undefined && v !== null && typeof v === 'object') return v
    result.constructionLicenseNumber = v as string | null | undefined
    hasField = true
  }

  // strengths: string | null
  if (b.strengths !== undefined) {
    const v = validateOptionalString(b.strengths, 'strengths', 2000)
    if (v !== undefined && v !== null && typeof v === 'object') return v
    result.strengths = v as string | null | undefined
    hasField = true
  }

  // specialties: string | null
  if (b.specialties !== undefined) {
    const v = validateOptionalString(b.specialties, 'specialties', 2000)
    if (v !== undefined && v !== null && typeof v === 'object') return v
    result.specialties = v as string | null | undefined
    hasField = true
  }

  if (b.invoiceRegistrationNumber !== undefined) {
    const v = validateOptionalString(
      b.invoiceRegistrationNumber,
      'invoiceRegistrationNumber',
      14
    )
    if (v !== undefined && v !== null && typeof v === 'object') return v
    if (typeof v === 'string' && !INVOICE_REGISTRATION_NUMBER_REGEX.test(v)) {
      return { error: 'invoiceRegistrationNumber must be in T followed by 13 digits format' }
    }
    result.invoiceRegistrationNumber = v as string | null | undefined
    hasField = true
  }

  if (result.businessCategorySmallCodes) {
    const selectedLargeCodes = new Set(result.businessCategoryLargeCodes ?? [])
    const hasInvalidChild = result.businessCategorySmallCodes.some((code) => {
      const parent = BUSINESS_CATEGORY_SMALL_TO_LARGE[code]
      return !parent || !selectedLargeCodes.has(parent)
    })
    if (hasInvalidChild) {
      return {
        error: 'businessCategorySmallCodes must belong to selected large categories',
      }
    }
  }

  if (!hasField) {
    return { error: 'At least one field is required for update' }
  }

  return result
}

/** 企業情報編集で常に必須とする項目（代表者名は DB 列追加後に拡張） */
export function validateCompanyProfileMandatoryFields(
  snapshot: CompanyProfileSnapshot,
): ValidationFailure | null {
  const details: Record<string, string> = {}
  if (!snapshot.name?.trim()) details.name = '企業名は必須です'
  if (!snapshot.postalCode?.trim()) details.postalCode = '郵便番号は必須です'
  if (!snapshot.prefecture?.trim()) details.prefecture = '都道府県は必須です'
  if (!snapshot.city?.trim()) details.city = '市町村は必須です'
  if (!snapshot.streetAddress?.trim()) details.streetAddress = '番地は必須です'
  if (!snapshot.contactEmail?.trim()) details.contactEmail = 'メールアドレスは必須です'
  if (!snapshot.contactPerson?.trim()) details.contactPerson = '登録者名は必須です'
  if (!snapshot.contactPhone?.trim()) details.contactPhone = '電話番号は必須です'
  if (Object.keys(details).length === 0) return null
  return { error: '必須項目が未入力です', details }
}

// --- Receiving Interest ---

const VALID_RECEIVING_INTERESTS = ['urgent', 'soon', 'if_timing'] as const
export type ReceivingInterest = (typeof VALID_RECEIVING_INTERESTS)[number]

export function validateReceivingInterestInput(
  body: unknown
): { receivingInterest: ReceivingInterest } | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }
  const { receivingInterest } = body as Record<string, unknown>
  if (!receivingInterest || typeof receivingInterest !== 'string') {
    return { error: 'receivingInterest is required' }
  }
  if (!VALID_RECEIVING_INTERESTS.includes(receivingInterest as ReceivingInterest)) {
    return { error: `receivingInterest must be one of: ${VALID_RECEIVING_INTERESTS.join(', ')}` }
  }
  return { receivingInterest: receivingInterest as ReceivingInterest }
}
