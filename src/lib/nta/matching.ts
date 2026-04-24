/**
 * Corporate name / address normalization and matching
 *
 * Used to compare NTA API response with company registration data.
 * Normalization handles common variations (full-width/half-width, abbreviations, etc.)
 */

export interface MatchResult {
  nameMatch: boolean
  addressMatch: boolean
  overall: 'match' | 'partial' | 'mismatch'
  details: {
    normalizedNtaName: string
    normalizedCompanyName: string
    normalizedNtaAddress: string
    normalizedCompanyAddress: string
    nameSimilarity: number
  }
}

// ── Full-width → half-width conversion ──────────────────────────────────

function fullWidthAlphanumToHalf(s: string): string {
  return s.replace(/[\uFF01-\uFF5E]/g, ch =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  )
}

function fullWidthDigitsToHalf(s: string): string {
  return s.replace(/[０-９]/g, ch =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  )
}

// ── Corporation type normalization ──────────────────────────────────────

const CORP_TYPE_MAP: [RegExp, string][] = [
  [/[（(]株[）)]/g, '株式会社'],
  [/[（(]有[）)]/g, '有限会社'],
  [/[（(]合[）)]/g, '合同会社'],
  [/[（(]資[）)]/g, '合資会社'],
  [/[（(]名[）)]/g, '合名会社'],
  [/[（(]医[）)]/g, '医療法人'],
  [/[（(]財[）)]/g, '一般財団法人'],
  [/[（(]社[）)]/g, '一般社団法人'],
]

// ── normalizeCorporateName ──────────────────────────────────────────────

export function normalizeCorporateName(name: string): string {
  let n = name

  // Full-width alphanumeric → half-width
  n = fullWidthAlphanumToHalf(n)

  // Corporation type abbreviation → full form
  for (const [pattern, replacement] of CORP_TYPE_MAP) {
    n = n.replace(pattern, replacement)
  }

  // Remove all whitespace (full-width and half-width)
  n = n.replace(/[\s\u3000]+/g, '')

  return n
}

// ── normalizeAddress ────────────────────────────────────────────────────

export function normalizeAddress(address: string): string {
  let a = address

  // Full-width digits → half-width
  a = fullWidthDigitsToHalf(a)

  // Full-width hyphens/dashes → half-width
  a = a.replace(/[ー－―‐]/g, '-')

  // 丁目/番地/番/号 → hyphen
  a = a.replace(/丁目/g, '-')
  a = a.replace(/番地/g, '-')
  a = a.replace(/番/g, '-')
  a = a.replace(/号/g, '')

  // Clean up trailing/double hyphens
  a = a.replace(/-+/g, '-')
  a = a.replace(/-$/, '')

  // Remove all whitespace
  a = a.replace(/[\s\u3000]+/g, '')

  return a
}

// ── Levenshtein similarity ──────────────────────────────────────────────

function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))

  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1])
    }
  }

  return dp[m][n]
}

function levenshteinSimilarity(a: string, b: string): number {
  if (a.length === 0 && b.length === 0) return 1
  const maxLen = Math.max(a.length, b.length)
  return 1 - levenshteinDistance(a, b) / maxLen
}

// ── matchCorporateInfo ──────────────────────────────────────────────────

export function matchCorporateInfo(
  ntaName: string,
  ntaAddress: { prefecture: string; city: string; street: string },
  companyName: string,
  companyAddress: string,
): MatchResult {
  const normalizedNtaName = normalizeCorporateName(ntaName)
  const normalizedCompanyName = normalizeCorporateName(companyName)

  const normalizedNtaAddress = normalizeAddress(
    `${ntaAddress.prefecture}${ntaAddress.city}${ntaAddress.street}`,
  )
  const normalizedCompanyAddress = normalizeAddress(companyAddress)

  // Name match: substring inclusion or Levenshtein similarity >= 0.8
  const nameSimilarity = levenshteinSimilarity(normalizedNtaName, normalizedCompanyName)
  const nameMatch =
    normalizedNtaName.includes(normalizedCompanyName) ||
    normalizedCompanyName.includes(normalizedNtaName) ||
    nameSimilarity >= 0.8

  // Address match: substring inclusion or prefix match (first 10 chars)
  const addressMatch =
    normalizedNtaAddress.includes(normalizedCompanyAddress) ||
    normalizedCompanyAddress.includes(normalizedNtaAddress) ||
    (normalizedNtaAddress.length >= 10 &&
      normalizedCompanyAddress.length >= 10 &&
      normalizedNtaAddress.slice(0, 10) === normalizedCompanyAddress.slice(0, 10))

  const overall: MatchResult['overall'] =
    nameMatch && addressMatch
      ? 'match'
      : nameMatch || addressMatch
        ? 'partial'
        : 'mismatch'

  return {
    nameMatch,
    addressMatch,
    overall,
    details: {
      normalizedNtaName,
      normalizedCompanyName,
      normalizedNtaAddress,
      normalizedCompanyAddress,
      nameSimilarity,
    },
  }
}
