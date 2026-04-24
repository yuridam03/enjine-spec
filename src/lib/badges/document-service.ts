/**
 * Badge application document lifecycle management
 *
 * - Upload: API Route から呼び出し
 * - Signed URL: Admin が閲覧時
 * - Delete: 承認/差し戻し時に即削除
 * - Cleanup: 30日超の orphan 書類を cron で削除
 */

import { createAdminClient } from '@/lib/supabase/admin'
import {
  STORAGE_BUCKETS,
  MAX_FILE_SIZE,
  ALLOWED_BADGE_DOCUMENT_TYPES,
  buildBadgeDocumentPath,
  validateFileSize,
  validateMimeType,
} from '@/lib/supabase/storage'

const MAX_DOCUMENTS_PER_APPLICATION = 5
const SIGNED_URL_EXPIRY_SECONDS = 600 // 10 minutes

// ── Upload ───────────────────────────────────────────────────────────────

export async function uploadBadgeDocuments(
  applicationId: string,
  files: File[],
): Promise<string[]> {
  if (files.length === 0) return []
  if (files.length > MAX_DOCUMENTS_PER_APPLICATION) {
    throw new Error(`Maximum ${MAX_DOCUMENTS_PER_APPLICATION} documents allowed`)
  }

  for (const file of files) {
    if (!validateFileSize(file.size)) {
      throw new Error(`File "${file.name}" exceeds maximum size of ${MAX_FILE_SIZE / 1024 / 1024}MB`)
    }
    if (!validateMimeType(file.type, STORAGE_BUCKETS.BADGE_DOCUMENTS)) {
      throw new Error(
        `File "${file.name}" has unsupported type. Allowed: ${ALLOWED_BADGE_DOCUMENT_TYPES.join(', ')}`,
      )
    }
  }

  const supabase = createAdminClient()
  const uploadedPaths: string[] = []

  for (const file of files) {
    const path = buildBadgeDocumentPath(applicationId, file.name)
    const buffer = Buffer.from(await file.arrayBuffer())

    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.BADGE_DOCUMENTS)
      .upload(path, buffer, { contentType: file.type })

    if (error) {
      // Cleanup already uploaded files
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from(STORAGE_BUCKETS.BADGE_DOCUMENTS)
          .remove(uploadedPaths)
          .catch(() => {})
      }
      throw new Error(`Failed to upload "${file.name}": ${error.message}`)
    }

    uploadedPaths.push(path)
  }

  return uploadedPaths
}

// ── Signed URL generation ────────────────────────────────────────────────

export async function getDocumentSignedUrls(
  documentUrls: string[],
): Promise<{ path: string; signedUrl: string; filename: string }[]> {
  if (documentUrls.length === 0) return []

  const supabase = createAdminClient()

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKETS.BADGE_DOCUMENTS)
    .createSignedUrls(documentUrls, SIGNED_URL_EXPIRY_SECONDS)

  if (error || !data) {
    throw new Error(`Failed to generate signed URLs: ${error?.message ?? 'unknown'}`)
  }

  return data.map((item) => {
    const path = item.path ?? ''
    const parts = path.split('/')
    const fullFilename = parts[parts.length - 1] ?? ''
    // Remove timestamp prefix: "1234567890_filename.pdf" → "filename.pdf"
    const filename = fullFilename.replace(/^\d+_/, '')
    return {
      path,
      signedUrl: item.signedUrl,
      filename,
    }
  })
}

// ── Deletion (fire-and-forget safe) ──────────────────────────────────────

export async function deleteBadgeDocuments(
  documentUrls: string[],
): Promise<void> {
  if (documentUrls.length === 0) return

  try {
    const supabase = createAdminClient()
    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.BADGE_DOCUMENTS)
      .remove(documentUrls)

    if (error) {
      console.error('Failed to delete badge documents:', error)
    }
  } catch (err) {
    console.error('Failed to delete badge documents (non-blocking):', err)
  }
}

// ── Orphan cleanup (cron用, 30日超の未審査書類を削除) ─────────────────────

export async function cleanupOrphanDocuments(): Promise<{
  deleted: number
  errors: number
}> {
  const supabase = createAdminClient()
  let deleted = 0
  let errors = 0

  // Find applications with document_urls that are rejected/approved but docs still listed
  // Also find submitted applications older than 30 days
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString()

  const { data: orphans } = await supabase
    .from('badge_applications')
    .select('id, document_urls')
    .neq('document_urls', '{}' as unknown as string[])
    .lte('created_at', thirtyDaysAgo)

  if (!orphans || orphans.length === 0) {
    return { deleted: 0, errors: 0 }
  }

  for (const app of orphans) {
    const urls = app.document_urls as string[]
    if (!urls || urls.length === 0) continue

    try {
      await supabase.storage
        .from(STORAGE_BUCKETS.BADGE_DOCUMENTS)
        .remove(urls)

      await supabase
        .from('badge_applications')
        .update({ document_urls: [] as string[], updated_at: new Date().toISOString() })
        .eq('id', app.id)

      deleted += urls.length
    } catch {
      errors += urls.length
    }
  }

  return { deleted, errors }
}
