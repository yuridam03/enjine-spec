import { stableId } from './core_migration_mapping.mjs'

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
]

const PREFECTURE_ALIAS_MAP = new Map(
  PREFECTURES.flatMap((prefecture) => {
    if (prefecture === '北海道') return [[prefecture, prefecture]]
    return [
      [prefecture, prefecture],
      [prefecture.slice(0, -1), prefecture],
    ]
  }),
)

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

export const SOURCE_FIELDS = [
  'postal_code',
  'prefecture',
  'street_address',
  'contact_phone',
  'contact_email',
  'contact_person',
]

export const STRUCTURED_FIELDS = [
  'postal_code',
  'prefecture',
  'city',
  'street_address',
  'building',
  'contact_phone',
  'contact_email',
  'contact_person',
  'contact_notes',
]

const RULE_CANDIDATE_DESCRIPTIONS = {
  backfill_postal_code_from_source:
    'source の郵便番号は正規化可能だが current structured に未反映',
  backfill_prefecture_from_source:
    'source の都道府県は正規化可能だが current structured に未反映',
  backfill_street_address_from_source:
    'source の住所本文は current structured に未反映',
  backfill_contact_phone_from_source:
    'source の電話番号は正規化可能だが current structured に未反映',
  backfill_contact_email_from_source:
    'source のメールは正規化可能だが current structured に未反映',
  backfill_contact_person_from_source:
    'source の担当者名は current structured に未反映',
  normalize_postal_code_format:
    '郵便番号は形式揺れを補正すれば structured quality を上げられる',
  normalize_phone_format:
    '電話番号は全角・記号揺れ補正で structured quality を上げられる',
  normalize_email_case_and_trim:
    'メールは trim / lowercase で structured quality を上げられる',
  review_prefecture_source_values:
    '都道府県 source が非正規値のため review が必要',
  review_phone_source_values:
    '電話番号 source が malformed のため review が必要',
  review_email_source_values:
    'メール source が malformed のため review が必要',
  city_building_split_requires_rule:
    '住所本文はあるが city / building の自動分解ルールが未整備',
}

function emptyFieldStats() {
  return {
    present: 0,
    normalized_valid: 0,
    malformed: 0,
    matched_source: 0,
    missing_in_current: 0,
    mismatch: 0,
  }
}

function normalizeWhitespace(value) {
  return value.replace(/\s+/g, ' ').trim()
}

function toHalfWidth(value) {
  return value
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[Ａ-Ｚａ-ｚ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
}

function normalizeDashVariants(value) {
  return value.replace(/[－―‐ｰ]/g, '-')
}

function normalizePhoneDashVariants(value) {
  return value.replace(/[－ー―‐ｰ]/g, '-')
}

function normalizeMaybeString(value) {
  if (typeof value !== 'string') return null
  const normalized = normalizeWhitespace(toHalfWidth(value))
  return normalized.length > 0 ? normalized : null
}

function normalizeFreeText(value, maxLen) {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  return normalized.slice(0, maxLen)
}

export function normalizePostalCode(value) {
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

export function normalizePrefecture(value) {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  return PREFECTURE_ALIAS_MAP.get(normalized) ?? null
}

export function normalizeContactPhone(value) {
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

export function normalizeContactEmail(value) {
  const normalized = normalizeMaybeString(value)
  if (!normalized) return null
  const lowered = normalized.toLowerCase()
  return EMAIL_RE.test(lowered) ? lowered : null
}

export function normalizeContactPerson(value) {
  return normalizeFreeText(value, 100)
}

export function normalizeStreetAddress(value) {
  return normalizeFreeText(value, 300)
}

export function normalizeCity(value) {
  return normalizeFreeText(value, 100)
}

export function normalizeBuilding(value) {
  return normalizeFreeText(value, 200)
}

export function normalizeContactNotes(value) {
  return normalizeFreeText(value, 500)
}

function matchPrefecturePrefix(raw) {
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

function looksLikeBuildingSegment(value) {
  if (!value) return false
  return BUILDING_HINT_RE.test(value)
}

function splitStreetAndBuilding(raw) {
  if (!raw) {
    return {
      street_address: null,
      building: null,
    }
  }

  const segments = raw.split(/\s+/).filter(Boolean)
  if (segments.length <= 1) {
    return {
      street_address: normalizeStreetAddress(raw),
      building: null,
    }
  }

  for (let size = Math.min(2, segments.length - 1); size >= 1; size -= 1) {
    const buildingCandidate = normalizeWhitespace(segments.slice(-size).join(' '))
    if (!looksLikeBuildingSegment(buildingCandidate)) continue

    return {
      street_address: normalizeStreetAddress(
        normalizeWhitespace(segments.slice(0, -size).join(' '))
      ),
      building: normalizeBuilding(buildingCandidate),
    }
  }

  return {
    street_address: normalizeStreetAddress(raw),
    building: null,
  }
}

export function parseLegacyAddressParts(address, explicitPrefecture = null) {
  let raw = normalizeMaybeString(address)
  const postal_code = normalizePostalCode(raw)
  if (raw && postal_code) {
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

  for (const pattern of CITY_PATTERNS) {
    const matched = raw?.match(pattern)
    if (!matched) continue

    const split = splitStreetAndBuilding(normalizeWhitespace(matched[2] ?? '') || null)
    return {
      postal_code,
      prefecture,
      city: normalizeCity(matched[1]),
      street_address: split.street_address,
      building: split.building,
    }
  }

  const split = splitStreetAndBuilding(raw)
  return {
    postal_code,
    prefecture,
    city: null,
    street_address: split.street_address,
    building: split.building,
  }
}

function asRawString(value) {
  return normalizeMaybeString(value)
}

function buildRepresentativeName(props) {
  const fullName = [asRawString(props.representativeLastName), asRawString(props.representativeFirstName)]
    .filter(Boolean)
    .join(' ')
  return fullName || null
}

function buildDisplayNameFromLegacy(props, companyName) {
  const fullName = buildRepresentativeName(props)
  return fullName || `${companyName} 担当`
}

function buildFallbackAddress(props) {
  const parts = [asRawString(props.prefectures), asRawString(props.address)].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : '住所未設定'
}

function buildFallbackContactInfo(props, companyName) {
  const parts = []
  const phone = asRawString(props.phoneNumber)
  const email = asRawString(props.email)
  const person = buildDisplayNameFromLegacy(props, companyName)

  if (phone) parts.push(`電話: ${phone}`)
  if (email) parts.push(`メール: ${email}`)
  if (person) parts.push(`担当: ${person}`)
  return parts.length > 0 ? parts.join(' / ') : '連絡先未設定'
}

export function deriveLegacyCompanyAuditRow(item) {
  const props = item?.properties ?? {}
  const name = asRawString(props.name) ?? '(missing_name)'
  const representativeName = buildRepresentativeName(props)
  const parsedAddress = parseLegacyAddressParts(props.address, props.prefectures)

  const sourceRaw = {
    postal_code: asRawString(props.postalCode),
    prefecture: asRawString(props.prefectures),
    street_address: asRawString(props.address),
    contact_phone: asRawString(props.phoneNumber),
    contact_email: asRawString(props.email),
    contact_person: representativeName,
  }

  const sourceNormalized = {
    postal_code: normalizePostalCode(props.postalCode) ?? parsedAddress.postal_code,
    prefecture: normalizePrefecture(props.prefectures) ?? parsedAddress.prefecture,
    street_address: parsedAddress.street_address ?? normalizeStreetAddress(props.address),
    contact_phone: normalizeContactPhone(props.phoneNumber),
    contact_email: normalizeContactEmail(props.email),
    contact_person: normalizeContactPerson(representativeName),
  }

  return {
    legacyId: item.id,
    currentId: stableId('cmp', `legacy-company:${item.id}`),
    name,
    sourceRaw,
    sourceNormalized,
    fallback: {
      address: buildFallbackAddress(props),
      contact_info: buildFallbackContactInfo(props, name),
    },
  }
}

export function deriveCurrentCompanyAuditRow(row) {
  const currentRaw = {
    postal_code: asRawString(row.postal_code),
    prefecture: asRawString(row.prefecture),
    city: asRawString(row.city),
    street_address: asRawString(row.street_address),
    building: asRawString(row.building),
    contact_phone: asRawString(row.contact_phone),
    contact_email: asRawString(row.contact_email),
    contact_person: asRawString(row.contact_person),
    contact_notes: asRawString(row.contact_notes),
  }

  const currentNormalized = {
    postal_code: normalizePostalCode(row.postal_code),
    prefecture: normalizePrefecture(row.prefecture),
    city: normalizeCity(row.city),
    street_address: normalizeStreetAddress(row.street_address),
    building: normalizeBuilding(row.building),
    contact_phone: normalizeContactPhone(row.contact_phone),
    contact_email: normalizeContactEmail(row.contact_email),
    contact_person: normalizeContactPerson(row.contact_person),
    contact_notes: normalizeContactNotes(row.contact_notes),
  }

  return {
    id: row.id,
    name: asRawString(row.name) ?? '(missing_name)',
    currentRaw,
    currentNormalized,
    fallback: {
      address: asRawString(row.address),
      contact_info: asRawString(row.contact_info),
    },
  }
}

function pushLimited(list, value, limit) {
  if (list.length < limit) list.push(value)
}

function finalizeRuleCandidates(candidateCounts) {
  return Object.entries(candidateCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({
      id,
      count,
      description: RULE_CANDIDATE_DESCRIPTIONS[id] ?? id,
    }))
}

function compareSourceBackedField(field, sourceRow, currentRow, fieldStats, malformedRows, sampleLimit) {
  const sourceRaw = sourceRow.sourceRaw[field]
  const sourceNormalized = sourceRow.sourceNormalized[field]

  if (sourceRaw) {
    fieldStats.source[field].present += 1
    if (sourceNormalized) {
      fieldStats.source[field].normalized_valid += 1
    } else {
      fieldStats.source[field].malformed += 1
      pushLimited(
        malformedRows,
        {
          scope: 'source',
          legacyId: sourceRow.legacyId,
          currentId: sourceRow.currentId,
          companyName: sourceRow.name,
          field,
          rawValue: sourceRaw,
          issue: 'source_malformed',
        },
        sampleLimit,
      )
    }
  }

  if (!currentRow) return { matched: 0, missing: 0, mismatch: 0, malformedCurrent: 0 }

  const currentRaw = currentRow.currentRaw[field]
  const currentNormalized = currentRow.currentNormalized[field]

  if (!sourceNormalized) {
    return { matched: 0, missing: 0, mismatch: 0, malformedCurrent: currentRaw && !currentNormalized ? 1 : 0 }
  }

  if (!currentNormalized) {
    fieldStats.current[field].missing_in_current += 1
    return { matched: 0, missing: 1, mismatch: 0, malformedCurrent: currentRaw && !currentNormalized ? 1 : 0 }
  }

  if (currentNormalized === sourceNormalized) {
    fieldStats.current[field].matched_source += 1
    return { matched: 1, missing: 0, mismatch: 0, malformedCurrent: 0 }
  }

  fieldStats.current[field].mismatch += 1
  pushLimited(
    malformedRows,
    {
      scope: 'comparison',
      legacyId: sourceRow.legacyId,
      currentId: sourceRow.currentId,
      companyName: sourceRow.name,
      field,
      sourceValue: sourceNormalized,
      currentValue: currentNormalized,
      issue: 'source_current_mismatch',
    },
    sampleLimit,
  )
  return { matched: 0, missing: 0, mismatch: 1, malformedCurrent: 0 }
}

export function analyzeCompanyStructuredCoverage({
  legacyCompanies,
  currentCompanies,
  sampleLimit = 100,
}) {
  const currentMap = new Map(
    currentCompanies.map((row) => {
      const derived = deriveCurrentCompanyAuditRow(row)
      return [derived.id, derived]
    }),
  )

  const fieldStats = {
    source: Object.fromEntries(SOURCE_FIELDS.map((field) => [field, emptyFieldStats()])),
    current: Object.fromEntries(STRUCTURED_FIELDS.map((field) => [field, emptyFieldStats()])),
  }

  const malformedRows = []
  const lowConfidenceRows = []
  const mediumConfidenceRows = []
  const candidateCounts = Object.fromEntries(
    Object.keys(RULE_CANDIDATE_DESCRIPTIONS).map((key) => [key, 0]),
  )

  const summary = {
    totalLegacyCompanies: legacyCompanies.length,
    currentMatchedRows: 0,
    currentMissingRows: 0,
    confidence: {
      high: 0,
      medium: 0,
      low: 0,
      source_missing: 0,
    },
    rowCoverage: {
      address_fully_structured: 0,
      contact_fully_structured: 0,
      partial_structured: 0,
      fallback_only: 0,
      source_missing: 0,
    },
    fieldCoverage: fieldStats,
  }

  for (const item of legacyCompanies) {
    const sourceRow = deriveLegacyCompanyAuditRow(item)
    const currentRow = currentMap.get(sourceRow.currentId) ?? null

    if (currentRow) {
      summary.currentMatchedRows += 1
    } else {
      summary.currentMissingRows += 1
    }

    for (const field of STRUCTURED_FIELDS) {
      if (!currentRow) continue
      const currentRaw = currentRow.currentRaw[field]
      const currentNormalized = currentRow.currentNormalized[field]
      if (currentRaw) {
        fieldStats.current[field].present += 1
        if (currentNormalized) {
          fieldStats.current[field].normalized_valid += 1
        } else {
          fieldStats.current[field].malformed += 1
          pushLimited(
            malformedRows,
            {
              scope: 'current',
              legacyId: sourceRow.legacyId,
              currentId: sourceRow.currentId,
              companyName: sourceRow.name,
              field,
              rawValue: currentRaw,
              issue: 'current_malformed',
            },
            sampleLimit,
          )
        }
      }
    }

    let matched = 0
    let missing = 0
    let mismatch = 0
    let malformedCurrent = 0
    let sourceComparable = 0

    for (const field of SOURCE_FIELDS) {
      const compared = compareSourceBackedField(
        field,
        sourceRow,
        currentRow,
        fieldStats,
        malformedRows,
        sampleLimit,
      )

      matched += compared.matched
      missing += compared.missing
      mismatch += compared.mismatch
      malformedCurrent += compared.malformedCurrent

      if (sourceRow.sourceNormalized[field]) {
        sourceComparable += 1
      }
    }

    const addressComparable = ['postal_code', 'prefecture', 'street_address'].filter(
      (field) => sourceRow.sourceNormalized[field],
    ).length
    const contactComparable = ['contact_phone', 'contact_email', 'contact_person'].filter(
      (field) => sourceRow.sourceNormalized[field],
    ).length

    const matchedAddress = ['postal_code', 'prefecture', 'street_address'].filter(
      (field) =>
        sourceRow.sourceNormalized[field] &&
        currentRow?.currentNormalized[field] === sourceRow.sourceNormalized[field],
    ).length
    const matchedContact = ['contact_phone', 'contact_email', 'contact_person'].filter(
      (field) =>
        sourceRow.sourceNormalized[field] &&
        currentRow?.currentNormalized[field] === sourceRow.sourceNormalized[field],
    ).length

    const reasonCodes = []
    if (!currentRow) {
      reasonCodes.push('missing_current_row')
    }
    if (mismatch > 0) {
      reasonCodes.push('structured_mismatch')
    }
    if (missing > 0) {
      reasonCodes.push('missing_structured_fields')
    }
    if (malformedCurrent > 0) {
      reasonCodes.push('malformed_current_fields')
    }
    if (sourceComparable === 0) {
      reasonCodes.push('source_missing_or_unusable')
    }

    let confidence = 'low'
    if (sourceComparable === 0) {
      confidence = 'source_missing'
      summary.confidence.source_missing += 1
      summary.rowCoverage.source_missing += 1
    } else if (!currentRow || mismatch > 0 || malformedCurrent > 0) {
      confidence = 'low'
      summary.confidence.low += 1
    } else if (missing === 0) {
      confidence = 'high'
      summary.confidence.high += 1
    } else if (matched > 0) {
      confidence = 'medium'
      summary.confidence.medium += 1
    } else {
      confidence = 'low'
      summary.confidence.low += 1
    }

    if (addressComparable > 0 && matchedAddress === addressComparable) {
      summary.rowCoverage.address_fully_structured += 1
    }
    if (contactComparable > 0 && matchedContact === contactComparable) {
      summary.rowCoverage.contact_fully_structured += 1
    }
    if (currentRow && (matched > 0 || missing > 0 || mismatch > 0) && confidence !== 'high') {
      summary.rowCoverage.partial_structured += 1
    }
    if (
      currentRow &&
      STRUCTURED_FIELDS.every((field) => !currentRow.currentNormalized[field]) &&
      (currentRow.fallback.address || currentRow.fallback.contact_info)
    ) {
      summary.rowCoverage.fallback_only += 1
    }

    if (sourceRow.sourceRaw.postal_code && sourceRow.sourceNormalized.postal_code) {
      if (sourceRow.sourceRaw.postal_code !== sourceRow.sourceNormalized.postal_code) {
        candidateCounts.normalize_postal_code_format += 1
      }
      if (!currentRow?.currentNormalized.postal_code) {
        candidateCounts.backfill_postal_code_from_source += 1
      }
    }
    if (sourceRow.sourceRaw.prefecture) {
      if (!sourceRow.sourceNormalized.prefecture) {
        candidateCounts.review_prefecture_source_values += 1
      } else if (!currentRow?.currentNormalized.prefecture) {
        candidateCounts.backfill_prefecture_from_source += 1
      }
    }
    if (sourceRow.sourceRaw.street_address && sourceRow.sourceNormalized.street_address) {
      if (!currentRow?.currentNormalized.street_address) {
        candidateCounts.backfill_street_address_from_source += 1
      }
      if (!currentRow?.currentNormalized.city && !currentRow?.currentNormalized.building) {
        candidateCounts.city_building_split_requires_rule += 1
      }
    }
    if (sourceRow.sourceRaw.contact_phone) {
      if (!sourceRow.sourceNormalized.contact_phone) {
        candidateCounts.review_phone_source_values += 1
      } else {
        if (sourceRow.sourceRaw.contact_phone !== sourceRow.sourceNormalized.contact_phone) {
          candidateCounts.normalize_phone_format += 1
        }
        if (!currentRow?.currentNormalized.contact_phone) {
          candidateCounts.backfill_contact_phone_from_source += 1
        }
      }
    }
    if (sourceRow.sourceRaw.contact_email) {
      if (!sourceRow.sourceNormalized.contact_email) {
        candidateCounts.review_email_source_values += 1
      } else {
        if (sourceRow.sourceRaw.contact_email !== sourceRow.sourceNormalized.contact_email) {
          candidateCounts.normalize_email_case_and_trim += 1
        }
        if (!currentRow?.currentNormalized.contact_email) {
          candidateCounts.backfill_contact_email_from_source += 1
        }
      }
    }
    if (sourceRow.sourceRaw.contact_person && sourceRow.sourceNormalized.contact_person) {
      if (!currentRow?.currentNormalized.contact_person) {
        candidateCounts.backfill_contact_person_from_source += 1
      }
    }

    const rowPayload = {
      legacyId: sourceRow.legacyId,
      currentId: sourceRow.currentId,
      companyName: sourceRow.name,
      confidence,
      reasonCodes,
      sourceComparable,
      matched,
      missing,
      mismatch,
      source: sourceRow.sourceNormalized,
      current: currentRow?.currentNormalized ?? null,
      fallback: {
        source: sourceRow.fallback,
        current: currentRow?.fallback ?? null,
      },
    }

    if (confidence === 'low') {
      pushLimited(lowConfidenceRows, rowPayload, sampleLimit)
    } else if (confidence === 'medium') {
      pushLimited(mediumConfidenceRows, rowPayload, sampleLimit)
    }
  }

  return {
    summary,
    lowConfidenceRows,
    mediumConfidenceRows,
    malformedRows,
    ruleCandidates: finalizeRuleCandidates(candidateCounts),
  }
}
