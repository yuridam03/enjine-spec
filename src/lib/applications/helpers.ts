import {
  deriveStructuredCompanyFields,
  formatCompanyContactInfo,
} from '@/lib/companies/contact-address'

export interface ApplicationResponse {
  id: string
  projectId: string
  applicantCompanyId: string
  assignedUserIds: string[]
  status: string
  message: string | null
  createdAt: string
  updatedAt: string
}

export interface ApplicationListItem {
  id: string
  projectId: string
  status: string
  createdAt: string
  updatedAt: string
  /** 応募時の自由記述 */
  message: string | null
  applicantCompany: {
    id: string
    name: string
    address: string
    specialties: string | null
    strengths: string | null
    businessCategoryLargeCodes?: string[]
    businessCategorySmallCodes?: string[]
    receivingInterest: string
    logoUrl: string | null
    averageRating: number
    identityVerificationStatus: string
    antiSocialCheckStatus: string
    referralBadge: string | null
    websiteUrl: string | null
    capitalAmount: number | null
    instagramUrl: string | null
    facebookUrl: string | null
  }
  assignedUsers: {
    id: string
    displayName: string
    jobCategory: string | null
    qualifications: string[]
    avatarUrl: string | null
  }[]
}

export interface ApplicationDetail {
  id: string
  projectId: string
  status: string
  createdAt: string
  updatedAt: string
  project: {
    id: string
    title: string
    description: string
    location: string
    startDate: string
    endDate: string
    compensation: string
    status: string
  }
  applicantCompany: ApplicationCompanyContactDisclosure & {
    id: string
    name: string
    address: string
    specialties: string | null
    strengths: string | null
    receivingInterest: string
    logoUrl: string | null
    photoUrls: string[]
    averageRating: number
    identityVerificationStatus: string
    antiSocialCheckStatus: string
    referralBadge: string | null
  }
  postingCompany: ApplicationCompanyContactDisclosure
  assignedUsers: {
    id: string
    displayName: string
    jobCategory: string | null
    qualifications: string[]
    avatarUrl: string | null
    constructionRecords: {
      id: string
      content: string
      count: number
      yearsOfExperience: number
    }[]
  }[]
  chatRoomId: string | null
}

export interface ApplicationCompanyContactDisclosure {
  id: string
  name: string
  contactInfo: string | null
  contactPhone: string | null
  contactEmail: string | null
  contactPerson: string | null
  contactNotes: string | null
}

export const APPLICATION_STATUS_LABELS: Record<string, string> = {
  pending: '審査待ち',
  approved: '承認済み',
  rejected: '見送り',
}

export function applicationRowToResponse(
  row: Record<string, unknown>
): ApplicationResponse {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    applicantCompanyId: row.applicant_company_id as string,
    assignedUserIds: (row.assigned_user_ids as string[]) ?? [],
    status: row.status as string,
    message: (row.message as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}

export function applicationListItemToResponse(
  row: Record<string, unknown>,
  company: Record<string, unknown>,
  users: Record<string, unknown>[]
): ApplicationListItem {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    status: row.status as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    message: (row.message as string | null | undefined) ?? null,
    applicantCompany: {
      id: company.id as string,
      name: company.name as string,
      address: company.address as string,
      specialties: (company.specialties as string) ?? null,
      strengths: (company.strengths as string) ?? null,
      businessCategoryLargeCodes: (company.business_category_large_codes as string[]) ?? [],
      businessCategorySmallCodes: (company.business_category_small_codes as string[]) ?? [],
      receivingInterest: company.receiving_interest as string,
      logoUrl: (company.logo_url as string) ?? null,
      averageRating: company.average_rating as number,
      identityVerificationStatus: company.identity_verification_status as string,
      antiSocialCheckStatus: company.anti_social_check_status as string,
      referralBadge: (company.referral_badge as string) ?? null,
      websiteUrl: (company.website_url as string | null) ?? null,
      capitalAmount: (company.capital_amount as number | null) ?? null,
      instagramUrl: (company.instagram_url as string | null) ?? null,
      facebookUrl: (company.facebook_url as string | null) ?? null,
    },
    assignedUsers: users.map((u) => ({
      id: u.id as string,
      displayName: u.display_name as string,
      jobCategory: (u.job_category as string) ?? null,
      qualifications: (u.qualifications as string[]) ?? [],
      avatarUrl: (u.avatar_url as string) ?? null,
    })),
  }
}

export function applicationDetailToResponse(
  row: Record<string, unknown>,
  project: Record<string, unknown>,
  applicantCompany: Record<string, unknown>,
  postingCompany: Record<string, unknown>,
  users: Record<string, unknown>[],
  chatRoomId: string | null
): ApplicationDetail {
  const isApproved = row.status === 'approved'
  const applicantContact = companyContactDisclosureToResponse(
    applicantCompany,
    isApproved
  )
  const postingContact = companyContactDisclosureToResponse(
    postingCompany,
    isApproved
  )

  // Filter users to only those belonging to the applicant company (security: prevent data leak)
  const filteredUsers = users.filter(
    (u) => u.company_id === row.applicant_company_id
  )

  return {
    id: row.id as string,
    projectId: row.project_id as string,
    status: row.status as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    project: {
      id: project.id as string,
      title: project.title as string,
      description: project.description as string,
      location: project.location as string,
      startDate: project.start_date as string,
      endDate: project.end_date as string,
      compensation: project.compensation as string,
      status: project.status as string,
    },
    applicantCompany: {
      address: applicantCompany.address as string,
      specialties: (applicantCompany.specialties as string) ?? null,
      strengths: (applicantCompany.strengths as string) ?? null,
      receivingInterest: applicantCompany.receiving_interest as string,
      logoUrl: (applicantCompany.logo_url as string) ?? null,
      photoUrls: (applicantCompany.photo_urls as string[]) ?? [],
      averageRating: applicantCompany.average_rating as number,
      identityVerificationStatus: applicantCompany.identity_verification_status as string,
      antiSocialCheckStatus: applicantCompany.anti_social_check_status as string,
      referralBadge: (applicantCompany.referral_badge as string) ?? null,
      ...applicantContact,
    },
    postingCompany: postingContact,
    assignedUsers: filteredUsers.map((u) => ({
      id: u.id as string,
      displayName: u.display_name as string,
      jobCategory: (u.job_category as string) ?? null,
      qualifications: (u.qualifications as string[]) ?? [],
      avatarUrl: (u.avatar_url as string) ?? null,
      constructionRecords: ((u.construction_records as Record<string, unknown>[]) ?? []).map(
        (r) => ({
          id: r.id as string,
          content: r.content as string,
          count: r.count as number,
          yearsOfExperience: r.years_of_experience as number,
        })
      ),
    })),
    chatRoomId: isApproved ? chatRoomId : null,
  }
}

export function companyContactDisclosureToResponse(
  company: Record<string, unknown>,
  isApproved: boolean
): ApplicationCompanyContactDisclosure {
  const legacyContactInfo = (company.contact_info as string) ?? null

  if (!isApproved) {
    return {
      id: company.id as string,
      name: company.name as string,
      contactInfo: null,
      contactPhone: null,
      contactEmail: null,
      contactPerson: null,
      contactNotes: null,
    }
  }

  const structuredContact = deriveStructuredCompanyFields({
    contactInfo: legacyContactInfo,
    contactPhone: (company.contact_phone as string) ?? null,
    contactEmail: (company.contact_email as string) ?? null,
    contactPerson: (company.contact_person as string) ?? null,
    contactNotes: (company.contact_notes as string) ?? null,
  })
  const hasAnyContact = Boolean(
    structuredContact.contactPhone ||
      structuredContact.contactEmail ||
      structuredContact.contactPerson ||
      structuredContact.contactNotes ||
      legacyContactInfo
  )

  return {
    id: company.id as string,
    name: company.name as string,
    contactInfo: legacyContactInfo
      ? legacyContactInfo
      : hasAnyContact
        ? formatCompanyContactInfo(structuredContact, null)
        : null,
    contactPhone: structuredContact.contactPhone,
    contactEmail: structuredContact.contactEmail,
    contactPerson: structuredContact.contactPerson,
    contactNotes: structuredContact.contactNotes,
  }
}
