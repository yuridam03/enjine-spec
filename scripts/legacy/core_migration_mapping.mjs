import { createHash } from 'node:crypto'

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
const POSTAL_CODE_RE = /〒?\s*(\d{3})-?(\d{4})/
const BUILDING_HINT_RE =
  /(?:ビル|マンション|ハイツ|コーポ|ハイム|レジデンス|アパート|タワー|号室|[0-9０-９]+(?:F|階))/i
const CITY_PATTERNS = [
  /^(.+?市\s*.+?区)(.*)$/,
  /^(.+?郡.+?[町村])(.*)$/,
  /^(.+?市)(.*)$/,
  /^(.+?区)(.*)$/,
  /^(.+?町)(.*)$/,
  /^(.+?村)(.*)$/,
]

export function isFilled(value) {
  if (value === null || value === undefined) return false
  if (typeof value === 'string') return value.trim().length > 0
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object') return Object.keys(value).length > 0
  return true
}

export function asString(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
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

function normalizePostalCodeValue(value) {
  const raw = asString(value)
  if (!raw) return null
  const normalized = normalizeDashVariants(normalizeWhitespace(toHalfWidth(raw)))
  const matched = normalized.match(POSTAL_CODE_RE)
  if (matched) {
    return `${matched[1]}-${matched[2]}`
  }
  const digits = normalized.replace(/\D/g, '')
  if (digits.length === 7) {
    return `${digits.slice(0, 3)}-${digits.slice(3)}`
  }
  return null
}

function normalizePrefectureValue(value) {
  const raw = asString(value)
  if (!raw) return null
  return PREFECTURE_ALIAS_MAP.get(raw) ?? null
}

function normalizeContactPhoneValue(value) {
  const raw = asString(value)
  if (!raw) return null
  const normalized = normalizePhoneDashVariants(normalizeWhitespace(toHalfWidth(raw)))
  let ascii = normalized.replace(/[^\d+\-()\s]/g, '')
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

function normalizeContactEmailValue(value) {
  const raw = asString(value)
  if (!raw) return null
  const lowered = normalizeWhitespace(toHalfWidth(raw)).toLowerCase()
  return EMAIL_RE.test(lowered) ? lowered : null
}

function normalizeCityValue(value) {
  const raw = asString(value)
  if (!raw) return null
  return normalizeWhitespace(toHalfWidth(raw))
}

function normalizeStreetAddressValue(value) {
  const raw = asString(value)
  if (!raw) return null
  return normalizeWhitespace(toHalfWidth(raw))
}

function normalizeBuildingValue(value) {
  const raw = asString(value)
  if (!raw) return null
  return normalizeWhitespace(toHalfWidth(raw))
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
      street_address: normalizeStreetAddressValue(raw),
      building: null,
    }
  }

  for (let size = Math.min(2, segments.length - 1); size >= 1; size -= 1) {
    const buildingCandidate = normalizeWhitespace(segments.slice(-size).join(' '))
    if (!looksLikeBuildingSegment(buildingCandidate)) continue

    return {
      street_address: normalizeStreetAddressValue(
        normalizeWhitespace(segments.slice(0, -size).join(' '))
      ),
      building: normalizeBuildingValue(buildingCandidate),
    }
  }

  return {
    street_address: normalizeStreetAddressValue(raw),
    building: null,
  }
}

function parseStructuredAddressParts(address, explicitPrefecture = null) {
  let raw = asString(address)
  const postalCode = normalizePostalCodeValue(raw)
  if (raw && postalCode) {
    raw = normalizeWhitespace(raw.replace(POSTAL_CODE_RE, ''))
  }

  let prefecture = normalizePrefectureValue(explicitPrefecture)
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
      postal_code: postalCode,
      prefecture,
      city: normalizeCityValue(matched[1]),
      street_address: split.street_address,
      building: split.building,
    }
  }

  const split = splitStreetAndBuilding(raw)
  return {
    postal_code: postalCode,
    prefecture,
    city: null,
    street_address: split.street_address,
    building: split.building,
  }
}

export function asStringArray(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === 'string' && item.trim().length > 0)
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return [value.trim()]
  }
  return []
}

export function legacyBool(value) {
  if (value === true || value === 1) return true
  if (value && typeof value === 'object' && value['2'] === 1) return true
  return false
}

export function stableId(prefix, raw) {
  const digest = createHash('sha256').update(raw).digest('hex').slice(0, 22)
  return `${prefix}_${digest}`
}

export function microsToIso(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return new Date('2026-03-25T00:00:00Z').toISOString()
  }
  return new Date(Math.floor(value / 1000)).toISOString()
}

export function microsToDate(value, fallbackIso) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallbackIso.slice(0, 10)
  }
  return new Date(Math.floor(value / 1000)).toISOString().slice(0, 10)
}

export function cleanText(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function looksLikeEncodedLegacyGarbage(value) {
  if (typeof value !== 'string') return false
  const normalized = value.trim()
  if (normalized.length < 24) return false
  return /^[0-9a-f]+$/i.test(normalized)
}

export function sanitizeLegacyCategoryLabel(value) {
  const cleaned = cleanText(value)
  if (!cleaned) return null
  if (looksLikeEncodedLegacyGarbage(cleaned)) return null
  return cleaned
}

export function sanitizeLegacyFreeText(value) {
  const cleaned = cleanText(value)
  if (!cleaned) return ''
  if (looksLikeEncodedLegacyGarbage(cleaned)) return ''
  return cleaned
}

function sanitizeLegacyCategoryValues(values) {
  return unique(
    values
      .map((value) => sanitizeLegacyCategoryLabel(value))
      .filter(Boolean),
  )
}

export function unique(values) {
  return [...new Set(values.filter((value) => typeof value === 'string' && value.length > 0))]
}

export function chunk(items, size) {
  const result = []
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size))
  }
  return result
}

export function countBy(items, keyFn) {
  const counts = {}
  for (const item of items) {
    const key = keyFn(item)
    counts[key] = (counts[key] || 0) + 1
  }
  return counts
}

function buildAddress(prefecture, address) {
  const parts = [asString(prefecture), asString(address)].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : '住所未設定'
}

function buildContactInfo(props) {
  const parts = []
  const phone = normalizeContactPhoneValue(props.phoneNumber) ?? asString(props.phoneNumber)
  const email = normalizeContactEmailValue(props.email) ?? asString(props.email)
  const fullName = [asString(props.representativeLastName), asString(props.representativeFirstName)]
    .filter(Boolean)
    .join(' ')

  if (phone) parts.push(`電話: ${phone}`)
  if (email) parts.push(`メール: ${email}`)
  if (fullName) parts.push(`担当: ${fullName}`)
  return parts.length > 0 ? parts.join(' / ') : '連絡先未設定'
}

function buildDisplayName(props, companyName) {
  const fullName = [asString(props.representativeLastName), asString(props.representativeFirstName)]
    .filter(Boolean)
    .join(' ')
  return fullName || `${companyName} 担当`
}

function buildStructuredContactPerson(props) {
  const fullName = [asString(props.representativeLastName), asString(props.representativeFirstName)]
    .filter(Boolean)
    .join(' ')
  return fullName || null
}

function normalizeSignaturePart(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function parsePositiveInt(value, fallback = null) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.max(1, Math.trunc(value))
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const matched = value.match(/\d+/)
    if (matched) {
      return Math.max(1, Number.parseInt(matched[0], 10))
    }
  }
  return fallback
}

function buildSpecialties(props) {
  return sanitizeLegacyCategoryValues([
    ...asStringArray(props.constructionType),
    ...asStringArray(props.constructionWorkDistinction),
    ...asStringArray(props.mainConstruction),
  ]).join(' / ') || null
}

function buildProjectCompensation(props) {
  const directText = [
    props.paymentSchedule,
    props.totalPrice,
    props.compensation,
    props.budget,
    props.salary,
    props.companyInfo,
  ]
    .map((value) => sanitizeLegacyFreeText(value))
    .find((value) => value.length > 0)

  return directText || '要相談'
}

function buildProjectCategories(props) {
  return sanitizeLegacyCategoryValues([
    ...asStringArray(props.constructionType),
    ...asStringArray(props.buildingTypeParent),
    ...asStringArray(props.buildingTypeChild),
    ...asStringArray(props.constructionWorkDistinction),
    ...asStringArray(props.recruitmentType),
  ])
}

function buildProjectQualifications(props) {
  return sanitizeLegacyCategoryValues([
    ...asStringArray(props.applicationConditions),
    ...asStringArray(props.requiredQualifications),
    ...asStringArray(props.qualifications),
  ])
}

function mapProjectStatus(value) {
  const normalized = asString(value)?.toLowerCase()
  switch (normalized) {
    case 'publish':
    case 'updated_publish':
    case 'published':
    case 'open':
      return 'published'
    case 'pause':
    case 'closed':
    case 'close':
    case 'ended':
    case 'finish':
    case 'expired':
      return 'closed'
    case 'under_review':
    case 'review':
    case 'waiting_review':
    case 'checking':
      return 'under_review'
    case 'draft':
    case 'private':
      return 'draft'
    default:
      return 'draft'
  }
}

export function mapCompanyRows(companies) {
  const companyRows = []
  const userRows = []
  const companyIdMap = new Map()
  const companyAdminIdMap = new Map()
  const skipped = []
  const adminSourceCounts = new Map()
  const coverageGuards = {
    companiesCreatedWithSourceBlankStructured: 0,
    generatedContactPersonSuppressed: 0,
    malformedStructuredValuesSuppressed: {
      postal_code: 0,
      prefecture: 0,
      contact_phone: 0,
      contact_email: 0,
    },
  }

  for (const item of companies) {
    const props = item.properties ?? {}
    const rawAdminSource = asString(props.representativeUserId)
    if (rawAdminSource) {
      adminSourceCounts.set(rawAdminSource, (adminSourceCounts.get(rawAdminSource) || 0) + 1)
    }
  }

  for (const item of companies) {
    const props = item.properties ?? {}
    const name = asString(props.name)
    if (!name) {
      skipped.push({ legacyId: item.id, reason: 'missing_name' })
      continue
    }

    const companyId = stableId('cmp', `legacy-company:${item.id}`)
    const rawAdminSource = asString(props.representativeUserId)
    const adminSource =
      rawAdminSource && adminSourceCounts.get(rawAdminSource) === 1
        ? rawAdminSource
        : `${rawAdminSource || 'company'}:${item.id}`
    const userId = stableId('usr', `legacy-company-admin:${adminSource}`)
    const createdAt = microsToIso(props.createdAt || props.infoCreatedAt)
    const updatedAt = microsToIso(props.updatedAt || props.lastLoginAt || props.createdAt || props.infoCreatedAt)
    const parsedAddress = parseStructuredAddressParts(props.address, props.prefectures)
    const postalCode = normalizePostalCodeValue(props.postalCode) ?? parsedAddress.postal_code
    const prefecture = normalizePrefectureValue(props.prefectures) ?? parsedAddress.prefecture
    const city = parsedAddress.city
    const streetAddress = parsedAddress.street_address ?? normalizeStreetAddressValue(props.address)
    const building = parsedAddress.building
    const contactPhone = normalizeContactPhoneValue(props.phoneNumber)
    const contactEmail = normalizeContactEmailValue(props.email)
    const contactPerson = buildStructuredContactPerson(props)

    if (!postalCode && asString(props.postalCode)) {
      coverageGuards.malformedStructuredValuesSuppressed.postal_code += 1
    }
    if (!prefecture && asString(props.prefectures)) {
      coverageGuards.malformedStructuredValuesSuppressed.prefecture += 1
    }
    if (!contactPhone && asString(props.phoneNumber)) {
      coverageGuards.malformedStructuredValuesSuppressed.contact_phone += 1
    }
    if (!contactEmail && asString(props.email)) {
      coverageGuards.malformedStructuredValuesSuppressed.contact_email += 1
    }
    if (!contactPerson && buildDisplayName(props, name) === `${name} 担当`) {
      coverageGuards.generatedContactPersonSuppressed += 1
    }

    const structuredSourceCount = [
      postalCode,
      prefecture,
      city,
      streetAddress,
      building,
      contactPhone,
      contactEmail,
      contactPerson,
    ].filter(Boolean).length
    if (structuredSourceCount === 0) {
      coverageGuards.companiesCreatedWithSourceBlankStructured += 1
    }

    companyRows.push({
      id: companyId,
      name,
      address: buildAddress(props.prefectures, props.address),
      contact_info: buildContactInfo(props),
      postal_code: postalCode,
      prefecture: prefecture,
      city: city,
      street_address: streetAddress,
      building: building,
      contact_phone: contactPhone,
      contact_email: contactEmail,
      contact_person: contactPerson,
      contact_notes: null,
      construction_license_number: asString(props.constructionLicenseNumber),
      strengths: cleanText(props.oneServiceIntroduction) || cleanText(props.description) || null,
      specialties: buildSpecialties(props),
      logo_url: asString(props.iconURL),
      photo_urls: unique([asString(props.coverURL)].filter(Boolean)),
      status: 'active',
      receiving_interest: 'if_timing',
      receiving_interest_set_at: updatedAt,
      identity_verification_status: legacyBool(props.isIdentification) ? 'verified' : 'none',
      anti_social_check_status: 'none',
      referral_code: `legacy-${createHash('sha1').update(item.id).digest('hex').slice(0, 12)}`,
      referral_count: 0,
      average_rating: 0,
      created_at: createdAt,
      updated_at: updatedAt,
    })

    userRows.push({
      id: userId,
      company_id: companyId,
      display_name: buildDisplayName(props, name),
      email: null,
      line_user_id: `legacy_${createHash('sha1').update(adminSource).digest('hex').slice(0, 24)}`,
      phone_number: null,
      phone_verified: false,
      role: 'admin',
      avatar_url: asString(props.iconURL),
      created_at: createdAt,
      updated_at: updatedAt,
      line_notification_enabled: false,
    })

    companyIdMap.set(item.id, companyId)
    companyAdminIdMap.set(item.id, userId)
  }

  return {
    companyRows,
    userRows,
    companyIdMap,
    companyAdminIdMap,
    coverageGuards,
    skipped,
  }
}

function buildProjectRow(sourceKind, item, companyIdMap, companyAdminIdMap) {
  const props = item.properties ?? {}
  const legacyCompanyId = asString(props.companyId)
  const title = cleanText(props.title)
  const description = cleanText(props.content)
  const statusRaw = asString(props.status)

  if (!legacyCompanyId || !companyIdMap.has(legacyCompanyId)) {
    return { skipped: { legacyId: item.id, sourceKind, reason: 'company_not_imported' } }
  }
  if (!title || !description) {
    return { skipped: { legacyId: item.id, sourceKind, reason: 'missing_title_or_content' } }
  }
  if (statusRaw === 'deleted') {
    return { skipped: { legacyId: item.id, sourceKind, reason: 'deleted' } }
  }

  const createdAt = microsToIso(props.createdAt || props.publishedAt)
  const updatedAt = microsToIso(props.updatedAt || props.publishUpdatedAt || props.publishedAt || props.createdAt)
  const startDateIso = microsToIso(props.publishedAt || props.publishUpdatedAt || props.createdAt)
  const startDate = startDateIso.slice(0, 10)
  const endDateRaw = microsToDate(props.recruitmentLimitDate, startDateIso)
  const endDate = endDateRaw >= startDate ? endDateRaw : startDate
  const location = buildAddress(props.prefecture || props.prefectures, props.address)
  const jobCategories = buildProjectCategories(props)
  const qualifications = buildProjectQualifications(props)
  const headcount = parsePositiveInt(props.peopleNum, parsePositiveInt(props.requiredHeadcount, 1)) || 1
  const experienceYears = parsePositiveInt(props.recommendedElevation, null)

  const row = {
    id: stableId('prj', `legacy-${sourceKind}:${item.id}`),
    company_id: companyIdMap.get(legacyCompanyId),
    created_by_user_id: companyAdminIdMap.get(legacyCompanyId),
    title,
    description,
    required_job_categories: jobCategories,
    required_headcount: headcount,
    location,
    start_date: startDate,
    end_date: endDate,
    compensation: buildProjectCompensation(props),
    required_qualifications: qualifications,
    required_experience_years: experienceYears,
    status: mapProjectStatus(statusRaw),
    created_at: createdAt,
    updated_at: updatedAt,
  }

  const signature = [
    row.company_id,
    normalizeSignaturePart(row.title),
    normalizeSignaturePart(row.description),
    normalizeSignaturePart(row.location),
  ].join('|')

  return {
    row,
    signature,
    detail: {
      legacyId: item.id,
      sourceKind,
      status: row.status,
    },
  }
}

export function mapProjectRows(sources, companyIdMap, companyAdminIdMap) {
  const projectRows = []
  const skipped = []
  const signatureMap = new Map()
  const sourceCounts = {}

  for (const source of sources) {
    sourceCounts[source.kind] = source.items.length
    for (const item of source.items) {
      const mapped = buildProjectRow(source.kind, item, companyIdMap, companyAdminIdMap)
      if (mapped.skipped) {
        skipped.push(mapped.skipped)
        continue
      }

      if (signatureMap.has(mapped.signature)) {
        const previous = signatureMap.get(mapped.signature)
        skipped.push({
          legacyId: item.id,
          sourceKind: source.kind,
          reason: 'duplicate_signature',
          duplicateOf: previous,
        })
        continue
      }

      signatureMap.set(mapped.signature, {
        sourceKind: mapped.detail.sourceKind,
        legacyId: mapped.detail.legacyId,
        projectId: mapped.row.id,
      })
      projectRows.push(mapped.row)
    }
  }

  return {
    projectRows,
    skipped,
    sourceCounts,
    duplicateSignatureCount: skipped.filter((item) => item.reason === 'duplicate_signature').length,
  }
}

export function transformLegacyCore({ companies = [], users = [], collaborators = [], projects = [], jobs = [] }) {
  const {
    companyRows,
    userRows,
    companyIdMap,
    companyAdminIdMap,
    coverageGuards,
    skipped: skippedCompanies,
  } = mapCompanyRows(companies)

  const {
    projectRows,
    skipped: skippedProjects,
    sourceCounts: projectSourceCounts,
    duplicateSignatureCount,
  } = mapProjectRows(
    [
      { kind: 'collaborators', items: collaborators },
      { kind: 'projects', items: projects },
    ],
    companyIdMap,
    companyAdminIdMap,
  )

  const summary = {
    source: {
      companies: companies.length,
      users: users.length,
      collaborators: collaborators.length,
      projects: projects.length,
      jobs: jobs.length,
    },
    transformed: {
      companies: companyRows.length,
      users: userRows.length,
      projects: projectRows.length,
    },
    skipped: {
      companies: skippedCompanies.length,
      projects: skippedProjects.length,
      companyReasons: countBy(skippedCompanies, (item) => item.reason),
      projectReasons: countBy(skippedProjects, (item) => item.reason),
    },
    projectStatuses: countBy(projectRows, (item) => item.status),
    projectSourceCounts,
    duplicateProjectSignatures: duplicateSignatureCount,
    coverageGuards,
    deferredKinds: {
      users: users.length > 0 ? 'legacy users are not imported into current auth users' : null,
      jobs: jobs.length > 0 ? 'legacy jobs -> job_postings is deferred from 43-6' : null,
    },
  }

  return {
    companyRows,
    userRows,
    projectRows,
    summary,
    companyIdMap,
    companyAdminIdMap,
  }
}
