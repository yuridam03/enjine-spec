import { createHash } from 'node:crypto'

export const LEGACY_MEDIA_HOSTS = new Set([
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
])

const EXTENSIONS_BY_CONTENT_TYPE = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

function sha1Hex(input) {
  return createHash('sha1').update(input).digest('hex')
}

export function createMediaManifestId({ companyId, sourceHint, sourceUrl }) {
  return sha1Hex(`${companyId}|${sourceHint}|${sourceUrl}`)
}

export function isLegacyMediaUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false

  try {
    const parsed = new URL(value)
    return LEGACY_MEDIA_HOSTS.has(parsed.host.toLowerCase())
  } catch {
    return false
  }
}

export function inferMediaExtension({ sourceUrl, contentType = null }) {
  const normalizedContentType = contentType?.split(';')[0]?.trim().toLowerCase() ?? null
  if (normalizedContentType && EXTENSIONS_BY_CONTENT_TYPE[normalizedContentType]) {
    return EXTENSIONS_BY_CONTENT_TYPE[normalizedContentType]
  }

  try {
    const pathname = new URL(sourceUrl).pathname
    const match = pathname.match(/\.([a-z0-9]+)$/i)
    const rawExt = match?.[1]?.toLowerCase() ?? null
    if (!rawExt) return 'jpg'
    if (rawExt === 'jpeg') return 'jpg'
    if (rawExt === 'jpg' || rawExt === 'png' || rawExt === 'webp' || rawExt === 'gif') {
      return rawExt
    }
  } catch {
    return 'jpg'
  }

  return 'jpg'
}

export function buildCompanyMediaTarget({
  companyId,
  sourceHint,
  sourceUrl,
  contentType = null,
}) {
  const ext = inferMediaExtension({ sourceUrl, contentType })

  if (sourceHint === 'company_logo') {
    return {
      bucket: 'companies',
      path: `${companyId}/logo.${ext}`,
      ext,
    }
  }

  if (sourceHint === 'company_photo') {
    const photoId = `legacy_${sha1Hex(sourceUrl).slice(0, 24)}`
    return {
      bucket: 'companies',
      path: `${companyId}/photos/${photoId}.${ext}`,
      ext,
    }
  }

  throw new Error(`unsupported sourceHint: ${sourceHint}`)
}
