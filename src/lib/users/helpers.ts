export interface UserRow {
  id: string
  company_id: string | null
  line_user_id: string | null
  email: string | null
  display_name: string
  avatar_url: string | null
  phone_number: string | null
  phone_verified: boolean
  role: string
  job_category: string | null
  qualifications: string[] | null
  created_at: string
  updated_at: string
}

export interface UserResponse {
  id: string
  companyId: string | null
  displayName: string
  avatarUrl: string | null
  phoneNumber: string | null
  phoneVerified: boolean
  role: string
  jobCategory: string | null
  qualifications: string[]
  createdAt: string
  updatedAt: string
}

export interface UserPublicResponse {
  id: string
  companyId: string | null
  displayName: string
  avatarUrl: string | null
  jobCategory: string | null
  qualifications: string[]
  createdAt: string
}

export function maskPhoneNumber(phone: string | null): string | null {
  if (phone === null) return null
  if (phone.length === 11) {
    return `${phone.slice(0, 3)}-****-${phone.slice(7)}`
  }
  if (phone.length >= 4) {
    return `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`
  }
  return '****'
}

export function userRowToResponse(row: UserRow): UserResponse {
  return {
    id: row.id,
    companyId: row.company_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    phoneNumber: maskPhoneNumber(row.phone_number),
    phoneVerified: row.phone_verified,
    role: row.role,
    jobCategory: row.job_category,
    qualifications: row.qualifications ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function userRowToPublicResponse(row: UserRow): UserPublicResponse {
  return {
    id: row.id,
    companyId: row.company_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    jobCategory: row.job_category,
    qualifications: row.qualifications ?? [],
    createdAt: row.created_at,
  }
}
