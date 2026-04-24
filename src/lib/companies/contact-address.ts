const PREFECTURES = [
  '北海道',
  '青森県',
  '岩手県',
  '宮城県',
  '秋田県',
  '山形県',
  '福島県',
  '茨城県',
  '栃木県',
  '群馬県',
  '埼玉県',
  '千葉県',
  '東京都',
  '神奈川県',
  '新潟県',
  '富山県',
  '石川県',
  '福井県',
  '山梨県',
  '長野県',
  '岐阜県',
  '静岡県',
  '愛知県',
  '三重県',
  '滋賀県',
  '京都府',
  '大阪府',
  '兵庫県',
  '奈良県',
  '和歌山県',
  '鳥取県',
  '島根県',
  '岡山県',
  '広島県',
  '山口県',
  '徳島県',
  '香川県',
  '愛媛県',
  '高知県',
  '福岡県',
  '佐賀県',
  '長崎県',
  '熊本県',
  '大分県',
  '宮崎県',
  '鹿児島県',
  '沖縄県',
] as const

const PREFECTURE_ALIAS_ENTRIES: Array<[string, string]> = []
for (const prefecture of PREFECTURES) {
  PREFECTURE_ALIAS_ENTRIES.push([prefecture, prefecture])
  if (prefecture !== '北海道') {
    PREFECTURE_ALIAS_ENTRIES.push([prefecture.slice(0, -1), prefecture])
  }
}

const PREFECTURE_ALIAS_MAP = new Map<string, string>(PREFECTURE_ALIAS_ENTRIES)

const PREFECTURE_PREFIXES = [...PREFECTURE_ALIAS_MAP.keys()].sort(
  (left, right) => right.length - left.length
)

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const PHONE_RE = /(?:\+?\d[\d()\-\s]{8,}\d)/
const POSTAL_CODE_RE = /〒?\s*(\d{3})-?(\d{4})/
const BUILDING_HINT_RE = /(?:ビル|マンション|ハイツ|コーポ|ハイム|レジデンス|アパート|タワー|号室|[0-9０-９]+(?:F|階))/i
const CITY_PATTERNS = [
  /^(.+?市\s*.+?区)(.*)$/,
  /^(.+?郡.+?[町村])(.*)$/,
  /^(.+?市)(.*)$/,
  /^(.+?区)(.*)$/,
  /^(.+?町)(.*)$/,
  /^(.+?村)(.*)$/,
]

export interface CompanyStructuredFields {
  postalCode: string | null
  prefecture: string | null
  city: string | null
  streetAddress: string | null
  building: string | null
  contactPhone: string | null
  contactEmail: string | null
  contactPerson: string | null
  contactNotes: string | null
}

export interface CompanyStructuredSource extends Partial<CompanyStructuredFields> {
  address?: string | null
  contactInfo?: string | null
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function toHalfWidth(value: string): string {
  return value
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[Ａ-Ｚａ-ｚ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
}

function normalizeDashVariants(value: string): string {
  return value.replace(/[－―‐ｰ]/g, '-')
}

function normalizePhoneDashVariants(value: string): string {
  return value.replace(/[－ー―‐ｰ]/g, '-')
}

function normalizeMaybeString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = normalizeWhitespace(toHalfWidth(value))
  return normalized.length > 0 ? normalized : null
}

function escapeForRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchPrefecturePrefix(
  raw: string | null
): { prefecture: string | null; rest: string | null } {
  if (!raw) return { prefecture: null, rest: raw }

  for (const candidate of PREFECTURE_PREFIXES) {
    if (raw.startsWith(candidate)) {
      return {
        prefecture: PREFECTURE_ALIAS_MAP.get(candidate) ?? null,
        rest: normalizeWhitespace(raw.slice(candidate.length)) || null,
      }
    }
  }

  return { prefecture: null, rest: raw }
}

function looksLikeBuildingSegment(value: string | null): boolean {
  if (!value) return false
  return BUILDING_HINT_RE.test(value)
}

function splitStreetAndBuilding(
  raw: string | null
): Pick<CompanyStructuredFields, 'streetAddress' | 'building'> {
  if (!raw) {
    return {
      streetAddress: null,
      building: null,
    }
  }

  const segments = raw.split(/\s+/).filter(Boolean)
  if (segments.length <= 1) {
    return {
      streetAddress: raw,
      building: null,
    }
  }

  for (let size = Math.min(2, segments.length - 1); size >= 1; size -= 1) {
    const buildingCandidate = normalizeWhitespace(segments.slice(-size).join(' '))
    if (!looksLikeBuildingSegment(buildingCandidate)) continue

    const streetCandidate = normalizeWhitespace(segments.slice(0, -size).join(' '))
    return {
      streetAddress: streetCandidate || null,
      building: normalizeBuilding(buildingCandidate),
    }
  }

  return {
    streetAddress: raw,
    building: null,
  }
}

function splitCityAndStreet(
  raw: string | null
): Pick<CompanyStructuredFields, 'city' | 'streetAddress' | 'building'> {
  if (!raw) {
    return {
      city: null,
      streetAddress: null,
      building: null,
    }
  }

  for (const pattern of CITY_PATTERNS) {
    const matched = raw.match(pattern)
    if (!matched) continue

    const city = normalizeCity(matched[1])
    const rest = normalizeWhitespace(matched[2] ?? '') || null
    const streetAndBuilding = splitStreetAndBuilding(rest)

    return {
      city,
      streetAddress: streetAndBuilding.streetAddress,
      building: streetAndBuilding.building,
    }
  }

  const streetAndBuilding = splitStreetAndBuilding(raw)
  return {
    city: null,
    streetAddress: streetAndBuilding.streetAddress,
    building: streetAndBuilding.building,
  }
}

export function normalizePostalCode(value: unknown): string | null {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  const ascii = normalizeDashVariants(normalized)
  const matched = ascii.match(POSTAL_CODE_RE)
  if (matched) {
    return `${matched[1]}-${matched[2]}`
  }
  const digits = ascii.replace(/\D/g, '')
  if (digits.length === 7) {
    return `${digits.slice(0, 3)}-${digits.slice(3)}`
  }
  return null
}

export function normalizePrefecture(value: unknown): string | null {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  return PREFECTURE_ALIAS_MAP.get(normalized) ?? null
}

function normalizeFreeText(value: unknown, maxLen: number): string | null {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  return normalized.slice(0, maxLen)
}

export function normalizeContactPhone(value: unknown): string | null {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  let ascii = normalizePhoneDashVariants(normalized).replace(/[^\d+\-()\s]/g, '')
  const digits = ascii.replace(/\D/g, '')
  if (digits.length < 9) return null
  if (!/[-()\s]/.test(ascii)) {
    if (/^(070|080|090|050)\d{8}$/.test(digits)) {
      ascii = `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
    } else if (/^(03|06)\d{8}$/.test(digits)) {
      ascii = `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`
    }
  }
  return ascii
}

export function normalizeContactEmail(value: unknown): string | null {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  const lowered = normalized.toLowerCase()
  return EMAIL_RE.test(lowered) ? lowered : null
}

export function normalizeContactPerson(value: unknown): string | null {
  return normalizeFreeText(value, 100)
}

export function normalizeContactNotes(value: unknown): string | null {
  return normalizeFreeText(value, 500)
}

export function normalizeCity(value: unknown): string | null {
  return normalizeFreeText(value, 100)
}

export function normalizeStreetAddress(value: unknown): string | null {
  return normalizeFreeText(value, 300)
}

export function normalizeBuilding(value: unknown): string | null {
  return normalizeFreeText(value, 200)
}

export function hasAnyStructuredAddress(input: Partial<CompanyStructuredFields>): boolean {
  return Boolean(
    input.postalCode ||
      input.prefecture ||
      input.city ||
      input.streetAddress ||
      input.building
  )
}

export function hasAnyStructuredContact(input: Partial<CompanyStructuredFields>): boolean {
  return Boolean(
    input.contactPhone ||
      input.contactEmail ||
      input.contactPerson ||
      input.contactNotes
  )
}

export function parseLegacyAddressFallback(
  address: string | null | undefined,
  explicitPrefecture?: string | null
): Pick<CompanyStructuredFields, 'postalCode' | 'prefecture' | 'city' | 'streetAddress' | 'building'> {
  let raw = normalizeMaybeString(address)
  const postalCode = normalizePostalCode(raw)
  if (raw && postalCode) {
    raw = normalizeWhitespace(raw.replace(POSTAL_CODE_RE, ''))
  }

  let prefecture = normalizePrefecture(explicitPrefecture)
  if (prefecture && raw) {
    const consumed = matchPrefecturePrefix(raw)
    if (consumed.prefecture === prefecture) {
      raw = consumed.rest
    }
  }
  if (!prefecture && raw) {
    const consumed = matchPrefecturePrefix(raw)
    prefecture = consumed.prefecture
    raw = consumed.rest
  }

  const split = splitCityAndStreet(raw)

  return {
    postalCode,
    prefecture,
    city: split.city,
    streetAddress: split.streetAddress,
    building: split.building,
  }
}

function extractLabeledValue(source: string, labels: string[]): string | null {
  for (const label of labels) {
    const pattern = new RegExp(`${escapeForRegExp(label)}\\s*[:：]\\s*([^/]+)`)
    const match = source.match(pattern)
    if (match) return normalizeMaybeString(match[1])
  }
  return null
}

export function parseLegacyContactInfo(
  contactInfo: string | null | undefined
): Pick<CompanyStructuredFields, 'contactPhone' | 'contactEmail' | 'contactPerson' | 'contactNotes'> {
  const raw = normalizeMaybeString(contactInfo)
  if (!raw) {
    return {
      contactPhone: null,
      contactEmail: null,
      contactPerson: null,
      contactNotes: null,
    }
  }

  const contactPhone =
    normalizeContactPhone(extractLabeledValue(raw, ['電話', 'tel', 'TEL'])) ??
    normalizeContactPhone(raw.match(PHONE_RE)?.[0] ?? null)
  const contactEmail =
    normalizeContactEmail(extractLabeledValue(raw, ['メール', 'メ-ル', 'email', 'Email', 'E-mail'])) ??
    normalizeContactEmail(raw.match(EMAIL_RE)?.[0] ?? null)
  const contactPerson = normalizeContactPerson(extractLabeledValue(raw, ['担当']))

  let notes = raw
  for (const token of [
    contactPhone ? `電話: ${contactPhone}` : null,
    contactEmail ? `メール: ${contactEmail}` : null,
    contactPerson ? `担当: ${contactPerson}` : null,
  ]) {
    if (token) {
      notes = notes.replace(token, '')
    }
  }

  for (const label of ['電話', 'tel', 'TEL', 'メール', 'メ-ル', 'email', 'Email', 'E-mail', '担当']) {
    notes = notes.replace(new RegExp(`${escapeForRegExp(label)}\\s*[:：]\\s*`, 'g'), '')
  }

  notes = normalizeWhitespace(
    notes
      .replace(/\s*\/\s*/g, ' ')
      .replace(EMAIL_RE, '')
      .replace(PHONE_RE, '')
  )

  return {
    contactPhone,
    contactEmail,
    contactPerson,
    contactNotes: notes.length > 0 && notes !== raw ? notes : null,
  }
}

export function deriveStructuredCompanyFields(
  source: CompanyStructuredSource
): CompanyStructuredFields {
  const fallbackAddress = parseLegacyAddressFallback(source.address, source.prefecture ?? null)
  const fallbackContact = parseLegacyContactInfo(source.contactInfo)

  return {
    postalCode: normalizePostalCode(source.postalCode) ?? fallbackAddress.postalCode,
    prefecture: normalizePrefecture(source.prefecture) ?? fallbackAddress.prefecture,
    city: normalizeCity(source.city) ?? fallbackAddress.city,
    streetAddress: normalizeStreetAddress(source.streetAddress) ?? fallbackAddress.streetAddress,
    building: normalizeBuilding(source.building) ?? fallbackAddress.building,
    contactPhone:
      normalizeContactPhone(source.contactPhone) ?? fallbackContact.contactPhone,
    contactEmail:
      normalizeContactEmail(source.contactEmail) ?? fallbackContact.contactEmail,
    contactPerson:
      normalizeContactPerson(source.contactPerson) ?? fallbackContact.contactPerson,
    contactNotes:
      normalizeContactNotes(source.contactNotes) ?? fallbackContact.contactNotes,
  }
}

export function formatCompanyAddress(
  fields: Partial<CompanyStructuredFields>,
  legacyAddress?: string | null
): string {
  const parts = [
    normalizePrefecture(fields.prefecture),
    normalizeCity(fields.city),
    normalizeStreetAddress(fields.streetAddress),
    normalizeBuilding(fields.building),
  ].filter(Boolean)
  if (parts.length > 0) return parts.join('')
  return normalizeMaybeString(legacyAddress) ?? '住所未設定'
}

export function formatCompanyContactInfo(
  fields: Partial<CompanyStructuredFields>,
  legacyContactInfo?: string | null
): string {
  const parts = [
    normalizeContactPhone(fields.contactPhone)
      ? `電話: ${normalizeContactPhone(fields.contactPhone)}`
      : null,
    normalizeContactEmail(fields.contactEmail)
      ? `メール: ${normalizeContactEmail(fields.contactEmail)}`
      : null,
    normalizeContactPerson(fields.contactPerson)
      ? `担当: ${normalizeContactPerson(fields.contactPerson)}`
      : null,
    normalizeContactNotes(fields.contactNotes)
      ? `備考: ${normalizeContactNotes(fields.contactNotes)}`
      : null,
  ].filter(Boolean)
  if (parts.length > 0) return parts.join(' / ')
  return normalizeMaybeString(legacyContactInfo) ?? '連絡先未設定'
}
