/**
 * Supabase Storage helpers
 *
 * Bucket names, upload constraints, path builders, and validation functions.
 * Path structure follows design.md:
 *   /companies/{companyId}/logo.{ext}
 *   /companies/{companyId}/photos/{photoId}.{ext}
 *   /job-postings/{jobPostingId}/images/{imageId}.{ext}
 *   /messages/{chatRoomId}/{messageId}/{filename}.{ext}
 */

// ── Bucket names ────────────────────────────────────────────────────────
export const STORAGE_BUCKETS = {
  COMPANIES: 'companies',
  JOB_POSTINGS: 'job-postings',
  PROJECTS: 'projects',
  MESSAGES: 'messages',
  BADGE_DOCUMENTS: 'badge-documents',
  PURCHASE_ORDER_PDFS: 'purchase-order-pdfs',
  INVOICE_PDFS: 'invoices',
} as const

export type StorageBucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS]

// ── Upload constraints (Req16: 8MB) ─────────────────────────────────────
export const MAX_FILE_SIZE = 8_388_608 // 8 MB in bytes
export const CONTENT_LENGTH_SLACK_BYTES = 1_048_576 // 1 MiB transport overhead

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png'] as const
export const ALLOWED_PROJECT_ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const
export const ALLOWED_MESSAGE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const
export const ALLOWED_BADGE_DOCUMENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const
export const ALLOWED_PURCHASE_ORDER_PDF_TYPES = ['application/pdf'] as const
export const ALLOWED_INVOICE_PDF_TYPES = ['application/pdf'] as const

// ── Path builders ───────────────────────────────────────────────────────
export function buildCompanyLogoPath(companyId: string, ext: string): string {
  return `${companyId}/logo.${ext}`
}

export function buildCompanyPhotoPath(companyId: string, photoId: string, ext: string): string {
  return `${companyId}/photos/${photoId}.${ext}`
}

export function buildJobPostingImagePath(
  jobPostingId: string,
  imageId: string,
  ext: string
): string {
  return `${jobPostingId}/images/${imageId}.${ext}`
}

export function buildMessageAttachmentPath(
  chatRoomId: string,
  messageId: string,
  filename: string
): string {
  return `${chatRoomId}/${messageId}/${filename}`
}

export function buildProjectAttachmentPath(
  projectId: string,
  attachmentId: string,
  filename: string
): string {
  const sanitized = filename
    .replace(/[/\\]/g, '_')
    .replace(/\.\./g, '_')
    .replace(/^\.+/, '')
    .slice(0, 255)

  return `${projectId}/attachments/${attachmentId}_${sanitized}`
}

export function buildBadgeDocumentPath(
  applicationId: string,
  filename: string
): string {
  const sanitized = filename
    .replace(/[/\\]/g, '_')
    .replace(/\.\./g, '_')
    .replace(/^\.+/, '')
    .slice(0, 255)
  const ts = Date.now()
  return `${applicationId}/${ts}_${sanitized}`
}

export function buildPurchaseOrderPdfPath(
  orderingCompanyId: string,
  purchaseOrderId: string,
  fileName: string
): string {
  return `${orderingCompanyId}/${purchaseOrderId}/${fileName}`
}

export function buildInvoicePdfPath(
  companyId: string,
  invoiceId: string,
  fileName: string
): string {
  return `${companyId}/${invoiceId}/${fileName}`
}

// ── Validation ──────────────────────────────────────────────────────────
export function validateFileSize(sizeInBytes: number): boolean {
  return sizeInBytes > 0 && sizeInBytes <= MAX_FILE_SIZE
}

export function validateMimeType(mimeType: string, bucket: StorageBucket): boolean {
  switch (bucket) {
    case STORAGE_BUCKETS.COMPANIES:
    case STORAGE_BUCKETS.JOB_POSTINGS:
      return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(mimeType)
    case STORAGE_BUCKETS.PROJECTS:
      return (ALLOWED_PROJECT_ATTACHMENT_TYPES as readonly string[]).includes(mimeType)
    case STORAGE_BUCKETS.MESSAGES:
      return (ALLOWED_MESSAGE_TYPES as readonly string[]).includes(mimeType)
    case STORAGE_BUCKETS.BADGE_DOCUMENTS:
      return (ALLOWED_BADGE_DOCUMENT_TYPES as readonly string[]).includes(mimeType)
    case STORAGE_BUCKETS.PURCHASE_ORDER_PDFS:
      return (ALLOWED_PURCHASE_ORDER_PDF_TYPES as readonly string[]).includes(mimeType)
    case STORAGE_BUCKETS.INVOICE_PDFS:
      return (ALLOWED_INVOICE_PDF_TYPES as readonly string[]).includes(mimeType)
    default:
      return false
  }
}
