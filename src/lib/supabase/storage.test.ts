import { describe, it, expect } from 'vitest'
import {
  STORAGE_BUCKETS,
  ALLOWED_BADGE_DOCUMENT_TYPES,
  ALLOWED_INVOICE_PDF_TYPES,
  buildBadgeDocumentPath,
  buildInvoicePdfPath,
  validateMimeType,
} from './storage'

describe('STORAGE_BUCKETS', () => {
  it('should include BADGE_DOCUMENTS bucket', () => {
    expect(STORAGE_BUCKETS.BADGE_DOCUMENTS).toBe('badge-documents')
  })

  it('should include INVOICE_PDFS bucket', () => {
    expect(STORAGE_BUCKETS.INVOICE_PDFS).toBe('invoices')
  })
})

describe('ALLOWED_BADGE_DOCUMENT_TYPES', () => {
  it('should allow jpeg, png, and pdf', () => {
    expect(ALLOWED_BADGE_DOCUMENT_TYPES).toContain('image/jpeg')
    expect(ALLOWED_BADGE_DOCUMENT_TYPES).toContain('image/png')
    expect(ALLOWED_BADGE_DOCUMENT_TYPES).toContain('application/pdf')
  })
})

describe('buildBadgeDocumentPath', () => {
  it('should build a path with applicationId and sanitized filename', () => {
    const path = buildBadgeDocumentPath('bapp_7Mc6sQvY8wL1nPgW4jH0Za', 'license.pdf')
    expect(path).toMatch(/^bapp_7Mc6sQvY8wL1nPgW4jH0Za\/\d+_license\.pdf$/)
  })

  it('should sanitize path traversal characters', () => {
    const path = buildBadgeDocumentPath('bapp_7Mc6sQvY8wL1nPgW4jH0Za', '../../../etc/passwd')
    expect(path).not.toContain('..')
    // The path should only have applicationId/filename structure (exactly 2 parts)
    const parts = path.split('/')
    expect(parts).toHaveLength(2)
    expect(parts[0]).toBe('bapp_7Mc6sQvY8wL1nPgW4jH0Za')
    // The filename part should not contain path separators
    expect(parts[1]).not.toContain('/')
  })

  it('should sanitize backslash path separators', () => {
    const path = buildBadgeDocumentPath('bapp_7Mc6sQvY8wL1nPgW4jH0Za', 'sub\\file.pdf')
    expect(path).not.toContain('\\')
  })

  it('should remove leading dots from filename', () => {
    const path = buildBadgeDocumentPath('bapp_7Mc6sQvY8wL1nPgW4jH0Za', '.hidden')
    expect(path).not.toMatch(/\/\d+_\./)
  })

  it('should truncate long filenames to 255 chars', () => {
    const longName = 'a'.repeat(300) + '.pdf'
    const path = buildBadgeDocumentPath('bapp_7Mc6sQvY8wL1nPgW4jH0Za', longName)
    const filename = path.split('/')[1]
    // timestamp_ prefix + truncated name
    const nameWithoutTimestamp = filename.replace(/^\d+_/, '')
    expect(nameWithoutTimestamp.length).toBeLessThanOrEqual(255)
  })
})

describe('validateMimeType for badge-documents', () => {
  it('should accept jpeg for badge-documents', () => {
    expect(validateMimeType('image/jpeg', STORAGE_BUCKETS.BADGE_DOCUMENTS)).toBe(true)
  })

  it('should accept png for badge-documents', () => {
    expect(validateMimeType('image/png', STORAGE_BUCKETS.BADGE_DOCUMENTS)).toBe(true)
  })

  it('should accept pdf for badge-documents', () => {
    expect(validateMimeType('application/pdf', STORAGE_BUCKETS.BADGE_DOCUMENTS)).toBe(true)
  })

  it('should reject unsupported types for badge-documents', () => {
    expect(validateMimeType('text/plain', STORAGE_BUCKETS.BADGE_DOCUMENTS)).toBe(false)
    expect(validateMimeType('application/zip', STORAGE_BUCKETS.BADGE_DOCUMENTS)).toBe(false)
  })
})

describe('ALLOWED_INVOICE_PDF_TYPES', () => {
  it('should allow only pdf', () => {
    expect(ALLOWED_INVOICE_PDF_TYPES).toEqual(['application/pdf'])
  })
})

describe('buildInvoicePdfPath', () => {
  it('should build a path with companyId, invoiceId, and file name', () => {
    expect(
      buildInvoicePdfPath('cmp_7Mc6sQvY8wL1nPgW4jH0Za', 'inv_7Mc6sQvY8wL1nPgW4jH0Za', 'INV-00001.pdf')
    ).toBe('cmp_7Mc6sQvY8wL1nPgW4jH0Za/inv_7Mc6sQvY8wL1nPgW4jH0Za/INV-00001.pdf')
  })
})

describe('validateMimeType for invoices', () => {
  it('should accept pdf for invoices', () => {
    expect(validateMimeType('application/pdf', STORAGE_BUCKETS.INVOICE_PDFS)).toBe(true)
  })

  it('should reject non-pdf for invoices', () => {
    expect(validateMimeType('image/png', STORAGE_BUCKETS.INVOICE_PDFS)).toBe(false)
  })
})
