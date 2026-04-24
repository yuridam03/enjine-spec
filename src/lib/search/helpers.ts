import { createAdminClient } from '@/lib/supabase/admin'

// --- Types ---

export interface CompanySearchResult {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logoUrl: string | null
  photoUrls: string[]
  receivingInterest: string
  receivingInterestSetAt: string
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt: string | null
  referralBadge: string | null
  averageRating: number
  verifiedBadgeCount: number
  createdAt: string
  users: CompanyUserSummary[]
}

export interface CompanyUserSummary {
  id: string
  displayName: string
  avatarUrl: string | null
  jobCategory: string | null
  qualifications: string[]
}

/** `/search/users/[id]` で返す所属企業の公開情報（個人・施工実績レコードは含めない） */
export interface SearchUserPageCompanyDetail {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logoUrl: string | null
  photoUrls: string[]
  websiteUrl: string | null
  instagramUrl: string | null
  xUrl: string | null
  facebookUrl: string | null
  capitalAmount: number | null
  /** companies.contact_notes */
  contactNotes: string | null
  receivingInterest: string
  receivingInterestSetAt: string
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt: string | null
  referralBadge: string | null
  averageRating: number
  createdAt: string
}

export interface UserDetailResponse {
  company: SearchUserPageCompanyDetail
}

// --- RPC Result → Response ---

interface RpcCompany {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logo_url: string | null
  photo_urls: string[] | null
  receiving_interest: string
  receiving_interest_set_at: string
  identity_verification_status: string
  anti_social_check_status: string
  anti_social_check_expires_at: string | null
  referral_badge: string | null
  average_rating: number
  verified_badge_count?: number
  created_at: string
  users: RpcUser[]
}

interface RpcUser {
  id: string
  display_name: string
  avatar_url: string | null
  job_category: string | null
  qualifications: string[] | null
}

function mapUser(u: RpcUser): CompanyUserSummary {
  return {
    id: u.id,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    jobCategory: u.job_category,
    qualifications: u.qualifications ?? [],
  }
}

function mapCompany(c: RpcCompany): CompanySearchResult {
  return {
    id: c.id,
    name: c.name,
    address: c.address,
    strengths: c.strengths,
    specialties: c.specialties,
    logoUrl: c.logo_url,
    photoUrls: c.photo_urls ?? [],
    receivingInterest: c.receiving_interest,
    receivingInterestSetAt: c.receiving_interest_set_at,
    identityVerificationStatus: c.identity_verification_status,
    antiSocialCheckStatus: c.anti_social_check_status,
    antiSocialCheckExpiresAt: c.anti_social_check_expires_at ?? null,
    referralBadge: c.referral_badge,
    averageRating: c.average_rating,
    verifiedBadgeCount: c.verified_badge_count ?? 0,
    createdAt: c.created_at,
    users: (c.users ?? []).map(mapUser),
  }
}

export function searchResultToResponse(rpcResult: unknown): {
  companies: CompanySearchResult[]
  total: number
} {
  if (!rpcResult || typeof rpcResult !== 'object') {
    return { companies: [], total: 0 }
  }
  const data = rpcResult as { companies: RpcCompany[]; total: number }
  return {
    companies: (data.companies ?? []).map(mapCompany),
    total: data.total ?? 0,
  }
}

// --- User Detail Response ---

export function buildUserDetailResponse(company: Record<string, unknown>): UserDetailResponse {
  const photoUrlsRaw = company.photo_urls as string[] | null | undefined
  return {
    company: {
      id: company.id as string,
      name: company.name as string,
      address: company.address as string,
      strengths: (company.strengths as string | null) ?? null,
      specialties: (company.specialties as string | null) ?? null,
      logoUrl: (company.logo_url as string | null) ?? null,
      photoUrls: photoUrlsRaw ?? [],
      websiteUrl: (company.website_url as string | null) ?? null,
      instagramUrl: (company.instagram_url as string | null) ?? null,
      xUrl: (company.x_url as string | null) ?? null,
      facebookUrl: (company.facebook_url as string | null) ?? null,
      capitalAmount:
        company.capital_amount === null || company.capital_amount === undefined
          ? null
          : (company.capital_amount as number),
      contactNotes: (company.contact_notes as string | null) ?? null,
      receivingInterest: company.receiving_interest as string,
      receivingInterestSetAt: company.receiving_interest_set_at as string,
      identityVerificationStatus: company.identity_verification_status as string,
      antiSocialCheckStatus: company.anti_social_check_status as string,
      antiSocialCheckExpiresAt: (company.anti_social_check_expires_at as string | null) ?? null,
      referralBadge: (company.referral_badge as string | null) ?? null,
      averageRating: company.average_rating as number,
      createdAt: company.created_at as string,
    },
  }
}

// --- Shared DB fetch for user detail (API Route + Server Component) ---

export async function fetchUserDetail(userId: string): Promise<UserDetailResponse | null> {
  const supabase = createAdminClient()

  // 1. ユーザー取得（phone_verified = true のみ）
  const { data: targetUser, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .eq('phone_verified', true)
    .single()

  if (userError || !targetUser || !targetUser.company_id) {
    return null
  }

  // 2. 所属企業取得（active のみ）
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('*')
    .eq('id', targetUser.company_id)
    .eq('status', 'active')
    .single()

  if (companyError || !company) {
    return null
  }

  return buildUserDetailResponse(company as Record<string, unknown>)
}
