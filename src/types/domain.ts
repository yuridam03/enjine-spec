/**
 * Domain types — design.md TypeScript interfaces mapped to DB schema.
 * These provide application-level type safety on top of the auto-generated database.ts.
 */

// === Enums / Literal Types ===

export type CompanyStatus = 'provisional' | 'active' | 'suspended'
export type ReceivingInterest = 'urgent' | 'soon' | 'if_timing'
export type VerificationStatus = 'none' | 'pending' | 'verified' | 'failed'
export type ReferralBadge = 'bronze' | 'silver' | 'gold'
export type UserRole = 'admin' | 'member'
export type AuthProviderType = 'line' | 'google' | 'apple'
export type ProjectStatus = 'draft' | 'under_review' | 'published' | 'rejected' | 'closed'
export type ApplicationStatus = 'pending' | 'approved' | 'rejected'
export type JobType = 'full_time' | 'contract' | 'dispatch' | 'part_time' | 'freelance'
export type JobPostingStatus = 'draft' | 'under_review' | 'published' | 'rejected' | 'closed'
export type NotificationType =
  | 'new_application'
  | 'match_established'
  | 'new_message'
  | 'company_approved'
  | 'company_rejected'
  | 'project_approved'
  | 'project_rejected'
  | 'job_posting_submitted'
  | 'job_posting_approved'
  | 'job_posting_rejected'
  | 'anti_social_expiring'
  | 'phone_reverification_required'
  | 'identity_verified'
  | 'identity_failed'
  | 'anti_social_check_paid'
  | 'review_received'
  | 'referral_success'
  | 'badge_application_submitted'
  | 'badge_application_approved'
  | 'badge_application_rejected'
  | 'badge_expiring'
  | 'purchase_order_sent'
  | 'purchase_order_approved'
  | 'purchase_order_rejected'
  | 'purchase_order_cancelled'
  | 'purchase_order_completed'

export type PurchaseOrderStatus =
  | 'draft'
  | 'sent'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'cancelled'
export type InvoiceStatus = 'draft' | 'issued' | 'payment_confirmed' | 'cancelled'
export type PaymentMethod = 'bank_transfer' | 'cash' | 'other'
export type AttributionSourceType = 'referral' | 'seo' | 'paid' | 'direct' | 'unknown'
export type AttributionTouchpointType = 'first_touch' | 'latest_touch'
export type AttributionLinkType = 'signup' | 'login'

// === Badge Types ===

export type BadgeType =
  | 'identity'
  | 'corporate'
  | 'construction_license'
  | 'insurance'
  | 'ccus'
  | 'greensite'
  | 'antisocial'

export type NewBadgeType =
  | 'corporate'
  | 'construction_license'
  | 'insurance'
  | 'ccus'
  | 'greensite'

export type BadgeStatus = 'none' | 'pending' | 'verified' | 'expired'

export type BadgeApplicationStatus = 'submitted' | 'under_review' | 'approved' | 'rejected'

export interface CompanyBadge {
  id: string
  companyId: string
  badgeType: NewBadgeType
  status: BadgeStatus
  verifiedAt: Date | null
  expiresAt: Date | null
  metadata: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}

export interface BadgeApplication {
  id: string
  companyId: string
  badgeType: NewBadgeType
  status: BadgeApplicationStatus
  applicantUserId: string
  formData: Record<string, unknown>
  documentUrls: string[]
  reviewerAdminId: string | null
  reviewedAt: Date | null
  rejectionReason: string | null
  adminNotes: string | null
  createdAt: Date
  updatedAt: Date
}

export interface UnifiedBadgeInfo {
  badgeType: BadgeType
  status: BadgeStatus
  verifiedAt: string | null
  expiresAt: string | null
  isExpired: boolean
  isGracePeriod: boolean
}

// === Construction License Badge Types ===

/** 申請時のフォーム入力データ（badge_applications.application_data に格納） */
export interface ConstructionLicenseApplicationData {
  authorityCode: string       // '00'-'47'
  licenseCategory: 'general' | 'special'
  licenseYear: string         // 令和年号2桁
  licenseNumber: string       // 6桁数字
  licensedTypes: string[]     // CONSTRUCTION_LICENSE_TYPES から1つ以上
}

/** 承認後の確定データ（company_badges.metadata に格納） */
export interface ConstructionLicenseMetadata {
  authorityCode: string
  authorityName: string
  licenseCategory: 'general' | 'special'
  licenseYear: string
  licenseNumber: string
  licenseDisplay: string
  licensedTypes: string[]
  verifiedCompanyName: string
}

// === Domain Interfaces ===

export interface Company {
  id: string
  name: string
  address: string
  contactInfo: string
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
  logoUrl: string | null
  photoUrls: string[]
  status: CompanyStatus
  receivingInterest: ReceivingInterest
  receivingInterestSetAt: Date
  identityVerificationStatus: VerificationStatus
  stripeIdentitySessionId: string | null
  antiSocialCheckStatus: VerificationStatus
  antiSocialCheckExpiresAt: Date | null
  invoiceRegistrationNumber: string | null
  lastInvoiceSeq: number
  referralCode: string
  referralCount: number
  referralBadge: ReferralBadge | null
  averageRating: number
  rejectionReason: string | null
  createdAt: Date
  updatedAt: Date
}

export interface User {
  id: string
  companyId: string | null
  lineUserId: string | null
  email: string | null
  displayName: string
  avatarUrl: string | null
  phoneNumber: string | null
  phoneVerified: boolean
  phoneVerifiedAt: Date | null
  role: UserRole
  jobCategory: string | null
  qualifications: string[]
  lineNotificationEnabled: boolean
  createdAt: Date
  updatedAt: Date
}

export interface NotificationSettings {
  lineNotificationEnabled: boolean
}

export interface AuthProviderMetadata {
  migrated_from?: 'users.line_user_id' | 'users.google_id' | 'users.apple_id'
  migrated_at?: string
  [key: string]: unknown
}

export interface UserAuthProvider {
  id: string
  userId: string
  provider: AuthProviderType
  providerUserId: string
  email: string | null
  emailVerified: boolean
  displayName: string | null
  avatarUrl: string | null
  metadata: AuthProviderMetadata
  lastUsedAt: Date
  createdAt: Date
  updatedAt: Date
}

export interface ConstructionRecord {
  id: string
  userId: string
  content: string
  count: number
  yearsOfExperience: number
  createdAt: Date
  updatedAt: Date
}

export interface UserAvailability {
  id: string
  userId: string
  availableDate: Date
  createdAt: Date
}

export interface Project {
  id: string
  companyId: string
  createdByUserId: string
  title: string
  description: string
  requiredJobCategories: string[]
  requiredHeadcount: number
  location: string
  startDate: Date
  endDate: Date
  compensation: string
  attachments?: Array<{
    kind: 'image' | 'document'
    path: string
    fileName: string
    contentType: string
    size: number
    publicUrl: string
  }>
  requiredQualifications: string[]
  requiredExperienceYears: number | null
  status: ProjectStatus
  rejectionReason: string | null
  createdAt: Date
  updatedAt: Date
}

export interface Application {
  id: string
  projectId: string
  applicantCompanyId: string
  assignedUserIds: string[]
  status: ApplicationStatus
  createdAt: Date
  updatedAt: Date
}

export interface ChatRoom {
  id: string
  projectId: string
  companyIds: string[]
  participantUserIds: string[]
  createdAt: Date
}

export interface Message {
  id: string
  chatRoomId: string
  senderUserId: string
  content: string
  attachmentUrls: string[]
  readByUserIds: string[]
  createdAt: Date
}

export interface Notification {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId: string | null
  isRead: boolean
  createdAt: Date
}

export interface Review {
  id: string
  projectId: string
  reviewerCompanyId: string
  targetCompanyId: string
  rating: number
  comment: string | null
  createdAt: Date
}

export interface JobPosting {
  id: string
  companyId: string
  referenceNumber: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  salaryType?: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'annual' | 'piecework' | 'negotiable' | null
  salaryMinAmount?: number | null
  salaryMaxAmount?: number | null
  jobType: JobType
  benefits: string
  insurance: string
  preventSmoke: string
  workingHours: string
  holiday: string
  contractPeriod: string
  requirements: string | null
  headcount: number | null
  education: string | null
  trialPeriod: string | null
  businessContents: string | null
  jobInformation: string | null
  imageUrls: string[]
  status: JobPostingStatus
  rejectionReason: string | null
  publishedAt: Date | null
  expiresAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type AntiSocialCheckStatus =
  | 'payment_pending'
  | 'paid'
  | 'approved'
  | 'rejected'

export interface AntiSocialCheck {
  id: string
  companyId: string
  stripeCheckoutSessionId: string | null
  stripePaymentIntentId: string | null
  amount: number
  status: AntiSocialCheckStatus
  reviewedByAdminId: string | null
  reviewedAt: Date | null
  rejectionReason: string | null
  expiresAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface Referral {
  id: string
  referrerCompanyId: string
  referredCompanyId: string
  createdAt: Date
}

export interface Attribution {
  id: string
  sourceType: AttributionSourceType
  touchpointType: AttributionTouchpointType
  referralCode: string | null
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  utmTerm: string | null
  utmContent: string | null
  referrerUrl: string | null
  referrerDomain: string | null
  landingPage: string
  landingPath: string | null
  searchKeyword: string | null
  userAgent: string | null
  deviceType: string | null
  browserName: string | null
  osName: string | null
  clickId: string | null
  sessionKey: string | null
  attributedAt: Date
  createdAt: Date
  updatedAt: Date
}

export interface AttributionUserLink {
  id: string
  attributionId: string
  userId: string
  linkType: AttributionLinkType
  linkedAt: Date
  createdAt: Date
}

export interface SmsVerificationCode {
  id: string
  phoneNumber: string
  code: string
  expiresAt: Date
  verified: boolean
  createdAt: Date
}

export interface PurchaseOrder {
  id: string
  orderNumber: string
  applicationId: string
  projectId: string
  orderingCompanyId: string
  receivingCompanyId: string
  createdByUserId: string
  title: string
  description: string | null
  workLocation: string | null
  workPeriodStart: Date | null
  workPeriodEnd: Date | null
  paymentTerms: string | null
  paymentInformation: string | null
  deliveryConditions: string | null
  specialConditions: string | null
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  status: PurchaseOrderStatus
  sentAt: Date | null
  approvedAt: Date | null
  approvedByUserId: string | null
  rejectionReason: string | null
  pdfUrl: string | null
  createdAt: Date
  updatedAt: Date
}

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
  amount: number
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

export interface Invoice {
  id: string
  companyId: string
  clientCompanyId: string | null
  clientName: string
  clientAddress: string | null
  projectId: string | null
  orderId: string | null
  invoiceNumber: string
  issueDate: Date
  dueDate: Date | null
  status: InvoiceStatus
  subtotalAmount: number
  taxAmount8: number
  taxAmount10: number
  totalAmount: number
  notes: string | null
  pdfUrl: string | null
  issuerName: string | null
  issuerAddress: string | null
  issuerRegistrationNumber: string | null
  clientNameSnapshot: string | null
  clientAddressSnapshot: string | null
  issuedAt: Date | null
  paymentConfirmedAt: Date | null
  createdByUserId: string
  createdAt: Date
  updatedAt: Date
}

export interface InvoiceItem {
  id: string
  invoiceId: string
  description: string
  quantity: number
  unit: string | null
  unitPrice: number
  taxRate: 8 | 10
  amount: number
  sortOrder: number
  createdAt: Date
}

export interface PaymentRecord {
  id: string
  invoiceId: string
  amount: number
  paymentDate: Date
  paymentMethod: PaymentMethod
  notes: string | null
  recordedByUserId: string
  createdAt: Date
}

export interface CreatePurchaseOrderItemInput {
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
  sortOrder?: number
}

export interface CreatePurchaseOrderInput {
  applicationId: string
  title: string
  description?: string
  workLocation?: string
  workPeriodStart?: string
  workPeriodEnd?: string
  paymentTerms?: string
  paymentInformation?: string
  deliveryConditions?: string
  specialConditions?: string
  items: CreatePurchaseOrderItemInput[]
}

export interface UpdatePurchaseOrderInput {
  title?: string
  description?: string
  workLocation?: string
  workPeriodStart?: string
  workPeriodEnd?: string
  paymentTerms?: string
  paymentInformation?: string
  deliveryConditions?: string
  specialConditions?: string
  items?: CreatePurchaseOrderItemInput[]
  updatedAt: string
}
