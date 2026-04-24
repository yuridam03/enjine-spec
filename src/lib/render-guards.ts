const SUSPICIOUS_HEX_MIN_LENGTH = 24
const PASSED_ANTI_SOCIAL_CHECK_STATUSES = new Set(['verified', 'cleared'])

export function looksLikeSuspiciousText(value: string | null | undefined): boolean {
  if (typeof value !== 'string') {
    return false
  }

  const normalized = value.trim()
  if (normalized.length < SUSPICIOUS_HEX_MIN_LENGTH) {
    return false
  }

  return /^[0-9a-f]+$/i.test(normalized)
}

export function getSafeDisplayText(
  value: string | null | undefined,
  fallback: string | null = null
): string | null {
  if (typeof value !== 'string') {
    return fallback
  }

  const normalized = value.trim()
  if (!normalized || looksLikeSuspiciousText(normalized)) {
    return fallback
  }

  return normalized
}

export function filterSafeDisplayValues(values: Array<string | null | undefined>): string[] {
  return values
    .map((value) => getSafeDisplayText(value))
    .filter((value): value is string => value !== null)
}

export function shouldRenderAntiSocialBadge(
  status: string | null | undefined,
  expiresAt: string | null | undefined = null
): boolean {
  if (!status || !PASSED_ANTI_SOCIAL_CHECK_STATUSES.has(status)) {
    return false
  }

  if (!expiresAt) {
    return true
  }

  const expiry = new Date(expiresAt)
  if (Number.isNaN(expiry.getTime())) {
    return false
  }

  return expiry >= new Date()
}

export function serializeJsonLdForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
