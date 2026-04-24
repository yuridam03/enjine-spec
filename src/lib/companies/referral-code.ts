import { webcrypto } from 'node:crypto'

const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 30 chars, excludes 0/O/1/I/L

export function generateReferralCode(): string {
  const bytes = new Uint8Array(8)
  ;(webcrypto as unknown as Crypto).getRandomValues(bytes)
  return Array.from(bytes, (b) => CHARS[b % CHARS.length]).join('')
}
