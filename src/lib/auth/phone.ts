import { randomInt, createHash, timingSafeEqual } from 'crypto'

/**
 * Normalize a Japanese mobile phone number to E.164 format.
 * Accepts: 090-1234-5678, 09012345678, +819012345678
 * Returns: +819012345678
 */
export function normalizePhoneNumber(input: string): string {
  const cleaned = input.replace(/[-\s]/g, '')

  if (cleaned.startsWith('0')) {
    const e164 = '+81' + cleaned.slice(1)
    if (!isValidJapanesePhoneNumber(e164)) {
      throw new Error('Invalid phone number format')
    }
    return e164
  }

  if (cleaned.startsWith('+81')) {
    if (!isValidJapanesePhoneNumber(cleaned)) {
      throw new Error('Invalid phone number format')
    }
    return cleaned
  }

  throw new Error('Invalid phone number format')
}

/**
 * Validate a phone number in E.164 format is a Japanese mobile number.
 * Valid prefixes: +8170, +8180, +8190
 */
export function isValidJapanesePhoneNumber(e164: string): boolean {
  return /^\+81[789]0\d{8}$/.test(e164)
}

/**
 * Validate a phone number and return normalized form.
 * Accepts: 090-1234-5678, 09012345678, +819012345678
 */
export function validatePhoneNumber(phone: string): {
  valid: boolean
  normalized: string | null
  error?: string
} {
  try {
    const normalized = normalizePhoneNumber(phone)
    return { valid: true, normalized }
  } catch {
    return { valid: false, normalized: null, error: 'Invalid phone number format' }
  }
}

/**
 * Mask a phone number for display (AC 1.11).
 * Input: "09012345678" or "+819012345678" or "090-1234-5678"
 * Output: "090-****-5678"
 */
export function maskPhoneNumber(phone: string): string {
  // Strip hyphens/spaces and convert E.164 to domestic
  const cleaned = phone.replace(/[-\s]/g, '')
  let domestic: string
  if (cleaned.startsWith('+81')) {
    domestic = '0' + cleaned.slice(3)
  } else {
    domestic = cleaned
  }
  // Format: first 3 digits - **** - last 4 digits
  const prefix = domestic.slice(0, 3)
  const suffix = domestic.slice(-4)
  return `${prefix}-****-${suffix}`
}

/**
 * Generate a cryptographically secure 6-digit verification code.
 */
export function generateVerificationCode(): string {
  return randomInt(0, 1000000).toString().padStart(6, '0')
}

/**
 * Hash a verification code using SHA-256.
 */
export function hashVerificationCode(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

/**
 * Compare an input code against a stored hash using timing-safe comparison.
 */
export function safeCompareCodeHash(
  inputCode: string,
  storedHash: string,
): boolean {
  const inputHash = hashVerificationCode(inputCode)
  const a = Buffer.from(inputHash)
  const b = Buffer.from(storedHash)
  return a.length === b.length && timingSafeEqual(a, b)
}
