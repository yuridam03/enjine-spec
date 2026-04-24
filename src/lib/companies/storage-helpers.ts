/**
 * Supabase Storage URL から内部パスや photoId を抽出するヘルパー
 */

/**
 * Supabase Storage 公開 URL からバケット内パスを抽出
 * URL 形式: {SUPABASE_URL}/storage/v1/object/public/{bucket}/{path}
 */
export function extractStoragePath(publicUrl: string): string | null {
  try {
    const decoded = decodeURIComponent(publicUrl)
    const match = decoded.match(/\/storage\/v1\/object\/public\/[^/]+\/(.+)$/)
    return match ? match[1] : null
  } catch {
    const match = publicUrl.match(/\/storage\/v1\/object\/public\/[^/]+\/(.+)$/)
    return match ? match[1] : null
  }
}

/**
 * 写真 URL から photoId を抽出
 * URL 形式: .../companies/{companyId}/photos/{photoId}.{ext}
 */
export function extractPhotoId(url: string): string | null {
  const match = url.match(/\/photos\/([^/.]+)\.[^/]+$/)
  return match ? match[1] : null
}
