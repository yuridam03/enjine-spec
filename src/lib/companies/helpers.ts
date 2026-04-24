import {
  formatCompanyAddress,
  formatCompanyContactInfo,
  parseLegacyAddressFallback,
  parseLegacyContactInfo,
} from '@/lib/companies/contact-address'

export interface CompanyRow {
  id: string
  name: string
  address: string
  contact_info: string
  postal_code?: string | null
  prefecture?: string | null
  city?: string | null
  street_address?: string | null
  building?: string | null
  contact_phone?: string | null
  contact_email?: string | null
  contact_person?: string | null
  contact_notes?: string | null
  construction_license_number: string | null
  website_url?: string | null
  instagram_url?: string | null
  x_url?: string | null
  facebook_url?: string | null
  capital_amount?: number | null
  founded_year?: number | null
  employee_count?: number | null
  service_area_prefectures?: string[] | null
  business_category_large_codes?: string[] | null
  business_category_small_codes?: string[] | null
  strengths: string | null
  specialties: string | null
  logo_url: string | null
  photo_urls: string[] | null
  profile_base_hash?: string
  status: string
  receiving_interest: string
  receiving_interest_set_at: string
  identity_verification_status: string
  stripe_identity_session_id: string | null
  anti_social_check_status: string
  anti_social_check_expires_at: string | null
  invoice_registration_number?: string | null
  last_invoice_seq?: number
  referral_code: string
  referral_count: number
  referral_badge: string | null
  average_rating: number
  rejection_reason: string | null
  merged_into_company_id?: string | null
  merged_at?: string | null
  merged_by_user_id?: string | null
  merge_note?: string | null
  created_at: string
  updated_at: string
}

export interface CompanyResponse {
  id: string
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
  constructionLicenseNumber: string | null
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
  strengths: string | null
  specialties: string | null
  status: string
  receivingInterest: string
  receivingInterestSetAt: string
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt: string | null
  invoiceRegistrationNumber: string | null
  lastInvoiceSeq: number
  referralCode: string
  referralCount: number
  referralBadge: string | null
  averageRating: number
  logoUrl: string | null
  photoUrls: string[]
  rejectionReason: string | null
  mergedIntoCompanyId?: string | null
  mergedAt?: string | null
  mergedByUserId?: string | null
  mergeNote?: string | null
  createdAt: string
  updatedAt: string
}

export interface CompanyPublicResponse {
  id: string
  name: string
  address: string
  postalCode: string | null
  prefecture: string | null
  city: string | null
  streetAddress: string | null
  building: string | null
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
  strengths: string | null
  specialties: string | null
  status: string
  receivingInterest: string
  receivingInterestSetAt: string
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  referralBadge: string | null
  averageRating: number
  logoUrl: string | null
  photoUrls: string[]
  createdAt: string
}

export function companyRowToResponse(row: CompanyRow): CompanyResponse {
  const fallbackAddress = parseLegacyAddressFallback(row.address, row.prefecture ?? null)
  const fallbackContact = parseLegacyContactInfo(row.contact_info)
  const structuredAddress = {
    postalCode: row.postal_code ?? fallbackAddress.postalCode,
    prefecture: row.prefecture ?? fallbackAddress.prefecture,
    city: row.city ?? fallbackAddress.city,
    streetAddress: row.street_address ?? fallbackAddress.streetAddress,
    building: row.building ?? fallbackAddress.building,
  }
  const structuredContact = {
    contactPhone: row.contact_phone ?? fallbackContact.contactPhone,
    contactEmail: row.contact_email ?? fallbackContact.contactEmail,
    contactPerson: row.contact_person ?? fallbackContact.contactPerson,
    contactNotes: row.contact_notes ?? fallbackContact.contactNotes,
  }

  return {
    id: row.id,
    name: row.name,
    address: formatCompanyAddress(structuredAddress, row.address),
    contactInfo: formatCompanyContactInfo(structuredContact, row.contact_info),
    postalCode: structuredAddress.postalCode,
    prefecture: structuredAddress.prefecture,
    city: structuredAddress.city,
    streetAddress: structuredAddress.streetAddress,
    building: structuredAddress.building,
    contactPhone: structuredContact.contactPhone,
    contactEmail: structuredContact.contactEmail,
    contactPerson: structuredContact.contactPerson,
    contactNotes: structuredContact.contactNotes,
    constructionLicenseNumber: row.construction_license_number,
    websiteUrl: row.website_url ?? null,
    instagramUrl: row.instagram_url ?? null,
    xUrl: row.x_url ?? null,
    facebookUrl: row.facebook_url ?? null,
    capitalAmount: row.capital_amount ?? null,
    foundedYear: row.founded_year ?? null,
    employeeCount: row.employee_count ?? null,
    serviceAreaPrefectures: row.service_area_prefectures ?? [],
    businessCategoryLargeCodes: row.business_category_large_codes ?? [],
    businessCategorySmallCodes: row.business_category_small_codes ?? [],
    strengths: row.strengths,
    specialties: row.specialties,
    status: row.status,
    receivingInterest: row.receiving_interest,
    receivingInterestSetAt: row.receiving_interest_set_at,
    identityVerificationStatus: row.identity_verification_status,
    antiSocialCheckStatus: row.anti_social_check_status,
    antiSocialCheckExpiresAt: row.anti_social_check_expires_at,
    invoiceRegistrationNumber: row.invoice_registration_number ?? null,
    lastInvoiceSeq: row.last_invoice_seq ?? 0,
    referralCode: row.referral_code,
    referralCount: row.referral_count,
    referralBadge: row.referral_badge,
    averageRating: row.average_rating,
    logoUrl: row.logo_url,
    photoUrls: row.photo_urls ?? [],
    rejectionReason: row.rejection_reason,
    mergedIntoCompanyId: row.merged_into_company_id ?? null,
    mergedAt: row.merged_at ?? null,
    mergedByUserId: row.merged_by_user_id ?? null,
    mergeNote: row.merge_note ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function companyRowToPublicResponse(
  row: CompanyRow
): CompanyPublicResponse {
  const fallbackAddress = parseLegacyAddressFallback(row.address, row.prefecture ?? null)
  const structuredAddress = {
    postalCode: row.postal_code ?? fallbackAddress.postalCode,
    prefecture: row.prefecture ?? fallbackAddress.prefecture,
    city: row.city ?? fallbackAddress.city,
    streetAddress: row.street_address ?? fallbackAddress.streetAddress,
    building: row.building ?? fallbackAddress.building,
  }

  return {
    id: row.id,
    name: row.name,
    address: formatCompanyAddress(structuredAddress, row.address),
    postalCode: structuredAddress.postalCode,
    prefecture: structuredAddress.prefecture,
    city: structuredAddress.city,
    streetAddress: structuredAddress.streetAddress,
    building: structuredAddress.building,
    websiteUrl: row.website_url ?? null,
    instagramUrl: row.instagram_url ?? null,
    xUrl: row.x_url ?? null,
    facebookUrl: row.facebook_url ?? null,
    capitalAmount: row.capital_amount ?? null,
    foundedYear: row.founded_year ?? null,
    employeeCount: row.employee_count ?? null,
    serviceAreaPrefectures: row.service_area_prefectures ?? [],
    businessCategoryLargeCodes: row.business_category_large_codes ?? [],
    businessCategorySmallCodes: row.business_category_small_codes ?? [],
    strengths: row.strengths,
    specialties: row.specialties,
    status: row.status,
    receivingInterest: row.receiving_interest,
    receivingInterestSetAt: row.receiving_interest_set_at,
    identityVerificationStatus: row.identity_verification_status,
    antiSocialCheckStatus: row.anti_social_check_status,
    referralBadge: row.referral_badge,
    averageRating: row.average_rating,
    logoUrl: row.logo_url,
    photoUrls: row.photo_urls ?? [],
    createdAt: row.created_at,
  }
}
