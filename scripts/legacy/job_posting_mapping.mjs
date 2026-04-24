import { asString, asStringArray, cleanText, legacyBool, microsToIso, stableId, unique } from './core_migration_mapping.mjs'

const EMBEDDED_HEX_FIELDS = new Set([
  'jobLocation',
  'hiringOrganization',
  'baseSalary',
  'inexperiencedSalary',
  'experiencedSalary',
  'workingType',
  'companyInfo',
])

const LEGACY_STATUS_TO_JOB_POSTING_STATUS = {
  publish: 'published',
  updated_publish: 'published',
  repost_publish: 'published',
  open: 'published',
  pending: 'under_review',
  review: 'under_review',
  checking: 'under_review',
  rejected: 'rejected',
  pause: 'closed',
  expired: 'closed',
  close: 'closed',
  closed: 'closed',
  ended: 'closed',
  deleted: 'closed',
  draft: 'draft',
  private: 'draft',
}

const LEGACY_EMPLOYMENT_TO_JOB_TYPE = {
  FULL_TIME: 'full_time',
  PART_TIME: 'part_time',
  CONTRACTOR: 'freelance',
  TEMPORARY: 'dispatch',
  INTERN: 'contract',
  VOLUNTEER: 'contract',
  PER_DIEM: 'contract',
  OTHER: 'freelance',
}

const SALARY_UNIT_LABELS = {
  DAY: '日給',
  WEEK: '週給',
  MONTH: '月給',
  YEAR: '年収',
  HOUR: '時給',
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readVarint(buffer, startOffset) {
  let result = 0
  let shift = 0
  let offset = startOffset

  while (offset < buffer.length) {
    const byte = buffer[offset]
    result += (byte & 0x7f) * 2 ** shift
    offset += 1

    if ((byte & 0x80) === 0) {
      return { value: result, offset }
    }

    shift += 7
  }

  throw new Error('unterminated varint')
}

function readLengthDelimited(buffer, offset) {
  const { value: length, offset: afterLength } = readVarint(buffer, offset)
  const end = afterLength + length
  if (end > buffer.length) {
    throw new Error('invalid length-delimited field')
  }
  return { value: buffer.subarray(afterLength, end), offset: end }
}

function skipField(buffer, offset, wireType) {
  switch (wireType) {
    case 0:
      return readVarint(buffer, offset).offset
    case 1:
      return offset + 8
    case 2:
      return readLengthDelimited(buffer, offset).offset
    case 3: {
      let currentOffset = offset
      while (currentOffset < buffer.length) {
        const { value: innerKey, offset: afterInnerKey } = readVarint(buffer, currentOffset)
        const innerWireType = innerKey & 0x07
        currentOffset = afterInnerKey
        if (innerWireType === 4) {
          return currentOffset
        }
        currentOffset = skipField(buffer, currentOffset, innerWireType)
      }
      throw new Error('unterminated group field')
    }
    case 4:
      return offset
    case 5:
      return offset + 4
    default:
      throw new Error(`unsupported wire type: ${wireType}`)
  }
}

function normalizeDecodedText(value) {
  return value
    .replace(/\u0000/g, '')
    .replace(/[\u0001-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()
}

function decodeUtf8(buffer) {
  const text = normalizeDecodedText(buffer.toString('utf8'))
  return text.length > 0 ? text : null
}

function parseLegacyEntityBuffer(buffer) {
  const properties = {}
  let offset = 0

  while (offset < buffer.length) {
    const { value: key, offset: afterKey } = readVarint(buffer, offset)
    const fieldNumber = key >> 3
    const wireType = key & 0x07
    offset = afterKey

    if (fieldNumber === 15 && wireType === 2) {
      const { value: propertyBuffer, offset: afterProperty } = readLengthDelimited(buffer, offset)
      offset = afterProperty
      const property = parseLegacyProperty(propertyBuffer)
      if (property?.name) {
        properties[property.name] = property.value
      }
      continue
    }

    offset = skipField(buffer, offset, wireType)
  }

  return properties
}

function parseLegacyProperty(buffer) {
  let name = null
  let valueBuffer = null
  let offset = 0

  while (offset < buffer.length) {
    const { value: key, offset: afterKey } = readVarint(buffer, offset)
    const fieldNumber = key >> 3
    const wireType = key & 0x07
    offset = afterKey

    if ((fieldNumber === 3 || fieldNumber === 1) && wireType === 2) {
      const { value, offset: afterValue } = readLengthDelimited(buffer, offset)
      offset = afterValue
      name = decodeUtf8(value)
      continue
    }

    if (fieldNumber === 5 && wireType === 2) {
      const { value, offset: afterValue } = readLengthDelimited(buffer, offset)
      offset = afterValue
      valueBuffer = value
      continue
    }

    offset = skipField(buffer, offset, wireType)
  }

  if (!name || !valueBuffer) {
    return null
  }

  return {
    name,
    value: parseLegacyValueBuffer(valueBuffer),
  }
}

function mergeObjects(objects) {
  return objects.reduce((accumulator, current) => {
    for (const [key, value] of Object.entries(current)) {
      accumulator[key] = value
    }
    return accumulator
  }, {})
}

function parseLegacyValueBuffer(buffer) {
  const strings = []
  const numbers = []
  const nestedObjects = []
  let offset = 0

  while (offset < buffer.length) {
    const { value: key, offset: afterKey } = readVarint(buffer, offset)
    const fieldNumber = key >> 3
    const wireType = key & 0x07
    offset = afterKey

    if (wireType === 2) {
      const { value, offset: afterValue } = readLengthDelimited(buffer, offset)
      offset = afterValue
      try {
        const nested = parseLegacyEntityBuffer(value)
        if (Object.keys(nested).length > 0) {
          nestedObjects.push(nested)
          continue
        }
      } catch {
        // Fall through and treat the payload as a scalar string/bytes value.
      }

      const text = decodeUtf8(value)
      if (text !== null) {
        strings.push(text)
      }
      continue
    }

    if (wireType === 0) {
      const { value, offset: afterValue } = readVarint(buffer, offset)
      offset = afterValue
      numbers.push({ fieldNumber, value })
      continue
    }

    offset = skipField(buffer, offset, wireType)
  }

  if (nestedObjects.length > 0) {
    return mergeObjects(nestedObjects)
  }

  if (strings.length === 1 && numbers.length === 0) {
    return strings[0]
  }

  if (strings.length === 0 && numbers.length === 1) {
    const [{ fieldNumber, value }] = numbers
    if (fieldNumber === 2) {
      return value === 1
    }
    return value
  }

  if (strings.length > 0 && numbers.length === 0) {
    return strings.join(' / ')
  }

  if (strings.length === 0 && numbers.length > 1) {
    return numbers[0].value
  }

  return null
}

export function decodeLegacyEntityHex(hex) {
  if (typeof hex !== 'string' || hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null
  }

  try {
    const parsed = parseLegacyEntityBuffer(Buffer.from(hex, 'hex'))
    return Object.keys(parsed).length > 0 ? parsed : null
  } catch {
    return null
  }
}

export function normalizeLegacyJobPayload(payload) {
  const normalized = { ...(payload ?? {}) }

  for (const key of EMBEDDED_HEX_FIELDS) {
    if (typeof normalized[key] === 'string') {
      const decoded = decodeLegacyEntityHex(normalized[key])
      if (decoded) {
        normalized[key] = decoded
      }
    }
  }

  return normalized
}

function mapJobPostingStatus(value) {
  const normalized = asString(value)?.toLowerCase()
  return LEGACY_STATUS_TO_JOB_POSTING_STATUS[normalized] ?? 'draft'
}

function mapJobType(value) {
  const normalized = asString(value)
  return LEGACY_EMPLOYMENT_TO_JOB_TYPE[normalized] ?? 'contract'
}

function parsePositiveInt(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.max(1, Math.trunc(value))
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const matched = value.match(/\d+/)
    if (matched) {
      return Math.max(1, Number.parseInt(matched[0], 10))
    }
  }

  return null
}

function formatMoney(value) {
  return `${Number(value).toLocaleString('ja-JP')}円`
}

function formatLegacySalary(salary) {
  if (!isObject(salary) || !isObject(salary.value)) {
    return null
  }

  const unitLabel = SALARY_UNIT_LABELS[salary.value.unitText] ?? null
  if (!unitLabel) {
    return null
  }

  if (typeof salary.value.value === 'number' && Number.isFinite(salary.value.value)) {
    return `${unitLabel}${formatMoney(salary.value.value)}`
  }

  const minValue = typeof salary.value.minValue === 'number' ? salary.value.minValue : null
  const maxValue = typeof salary.value.maxValue === 'number' ? salary.value.maxValue : null

  if (minValue !== null && maxValue !== null) {
    return `${unitLabel}${formatMoney(minValue)}〜${formatMoney(maxValue)}`
  }

  if (minValue !== null) {
    return `${unitLabel}${formatMoney(minValue)}〜`
  }

  if (maxValue !== null) {
    return `${unitLabel}${formatMoney(maxValue)}`
  }

  return null
}

function normalizeSalaryModel(value) {
  const text = cleanText(value)
  if (!text) {
    return null
  }

  if (/^(年収|月給|時給|日給|週給).+円$/.test(text)) {
    return text
  }

  if (/^(年収|月給|時給|日給|週給).+万$/.test(text)) {
    return `${text}円`
  }

  return null
}

function buildSalary(props) {
  return (
    formatLegacySalary(props.baseSalary) ||
    formatLegacySalary(props.inexperiencedSalary) ||
    formatLegacySalary(props.experiencedSalary) ||
    normalizeSalaryModel(props.salaryModel) ||
    '給与は面談時に説明'
  )
}

function minutesToHHMM(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null
  }

  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function buildWorkingHours(props) {
  const workingType = isObject(props.workingType) ? props.workingType : null
  const workingHours = typeof props.workingHours === 'number' && Number.isFinite(props.workingHours)
    ? `${props.workingHours}時間`
    : null

  if (workingType?.type === 'fixed') {
    const start = minutesToHHMM(workingType.startTime)
    const end = minutesToHHMM(workingType.endTime)
    const breakText = typeof workingType.breakTime === 'number' && Number.isFinite(workingType.breakTime)
      ? `（休憩${workingType.breakTime}分）`
      : ''

    if (start && end) {
      return `${start}〜${end}${breakText}`
    }
  }

  if (workingType?.type === 'shift') {
    const breakText = typeof workingType.breakTime === 'number' && Number.isFinite(workingType.breakTime)
      ? ` / 休憩${workingType.breakTime}分`
      : ''
    return `シフト制${workingHours ? ` / 実働${workingHours}` : ''}${breakText}`
  }

  if (workingHours) {
    return legacyBool(props.isWorkingHoursFlexible) ? `実働${workingHours} / 現場により変動` : `実働${workingHours}`
  }

  return '勤務時間は面談時に説明'
}

function buildBenefits(props) {
  const parts = unique([
    cleanText(props.allowance),
    cleanText(props.salaryBonus),
    cleanText(props.recommendedPoint),
  ])

  return parts.join(' / ') || '福利厚生は面談時に説明'
}

function buildInsurance(props) {
  return cleanText(props.insuranceWelfare) || '加入保険は面談時に説明'
}

function buildPreventSmoke(props) {
  const caution = cleanText(props.cautionPoints)
  if (caution && /喫煙|禁煙/.test(caution)) {
    return caution
  }
  return '受動喫煙防止措置あり（詳細は面談時に説明）'
}

function buildHoliday(props) {
  return cleanText(props.holidaysVacations) || '休日・休暇は面談時に説明'
}

function buildContractPeriod(props) {
  const detail = cleanText(props.employmentDetail)
  if (detail) {
    return detail
  }

  return asString(props.employmentType) === 'FULL_TIME' ? '期間の定めなし' : '契約期間は面談時に説明'
}

function buildRequirements(props) {
  const constructionType = unique(asStringArray(props.constructionType))
  const parts = []

  if (constructionType.length > 0) {
    parts.push(`工種: ${constructionType.join(' / ')}`)
  }

  const targetCandidates = cleanText(props.targetCandidates)
  if (targetCandidates) {
    parts.push(targetCandidates)
  }

  return parts.length > 0 ? parts.join(' / ') : null
}

function buildBusinessContents(props) {
  const constructionType = unique(asStringArray(props.constructionType))
  const companyName = asString(props.companyInfo?.name) || asString(props.hiringOrganization?.name)
  const parts = []

  if (companyName) {
    parts.push(`${companyName}の求人情報`)
  }

  if (constructionType.length > 0) {
    parts.push(`対応工種: ${constructionType.join(' / ')}`)
  }

  return parts.length > 0 ? parts.join(' / ') : null
}

function buildJobInformation(props) {
  const parts = unique([
    cleanText(props.dailyFlow),
    cleanText(props.selectionProcess),
    cleanText(props.cautionPoints),
    cleanText(props.targetCandidates),
  ])

  return parts.length > 0 ? parts.join('\n\n') : null
}

function extractStateCity(props) {
  const address = isObject(props.jobLocation?.address) ? props.jobLocation.address : props.jobLocation
  return {
    state: asString(address?.addressRegion) || '未設定',
    city: asString(address?.addressLocality) || '未設定',
  }
}

function buildImageUrls(props) {
  return unique([asString(props.thumbnailUrl), asString(props.hiringOrganization?.logo)].filter(Boolean))
}

function buildReferenceNumber(legacyId) {
  return `JP-LEGACY-${legacyId}`
}

function countKey(counts, key) {
  counts[key] = (counts[key] || 0) + 1
}

export function transformLegacyJobs({ jobs, companyIds }) {
  const jobPostingRows = []
  const legacyJobLinks = []
  const summary = {
    sourceJobs: jobs.length,
    importedJobs: 0,
    importedPublishedJobs: 0,
    decodedEmbeddedFields: {},
    statusCounts: {},
    skipped: {},
  }

  for (const job of jobs) {
    const payload = isObject(job.payload) ? job.payload : {}
    if (Object.keys(payload).length === 0) {
      countKey(summary.skipped, 'empty_payload')
      continue
    }

    const normalized = normalizeLegacyJobPayload(payload)
    for (const key of EMBEDDED_HEX_FIELDS) {
      if (normalized[key] !== payload[key]) {
        countKey(summary.decodedEmbeddedFields, key)
      }
    }

    const legacyCompanyId = asString(normalized.companyId)
    if (!legacyCompanyId) {
      countKey(summary.skipped, 'missing_company_id')
      continue
    }

    const companyId = stableId('cmp', `legacy-company:${legacyCompanyId}`)
    if (!companyIds.has(companyId)) {
      countKey(summary.skipped, 'unresolved_company')
      continue
    }

    const title = cleanText(normalized.title)
    if (!title) {
      countKey(summary.skipped, 'missing_title')
      continue
    }

    const status = mapJobPostingStatus(normalized.status)
    const { state, city } = extractStateCity(normalized)
    const createdAt = microsToIso(normalized.createdAt || normalized.publishedAt || normalized.publishUpdatedAt)
    const updatedAt = microsToIso(
      normalized.updatedAt || normalized.publishUpdatedAt || normalized.publishedAt || normalized.createdAt,
    )
    const publishedAt = normalized.publishedAt ? microsToIso(normalized.publishedAt) : null
    const expiresAt = normalized.validThrough ? microsToIso(normalized.validThrough) : null
    const jobPostingId = stableId('jpst', `legacy-job:${job.rootId}`)

    const row = {
      id: jobPostingId,
      company_id: companyId,
      reference_number: buildReferenceNumber(job.rootId),
      title,
      description: cleanText(normalized.description) || '求人詳細は面談時に説明',
      state,
      city,
      station: null,
      salary: buildSalary(normalized),
      job_type: mapJobType(normalized.employmentType),
      benefits: buildBenefits(normalized),
      insurance: buildInsurance(normalized),
      prevent_smoke: buildPreventSmoke(normalized),
      working_hours: buildWorkingHours(normalized),
      holiday: buildHoliday(normalized),
      contract_period: buildContractPeriod(normalized),
      requirements: buildRequirements(normalized),
      headcount: parsePositiveInt(normalized.headcount || normalized.peopleNum || normalized.recruitmentCount),
      education: cleanText(normalized.education) || null,
      trial_period: cleanText(normalized.trialPeriod) || null,
      business_contents: buildBusinessContents(normalized),
      job_information: buildJobInformation(normalized),
      image_urls: buildImageUrls(normalized),
      status,
      published_at: publishedAt,
      expires_at: expiresAt,
      created_at: createdAt,
      updated_at: updatedAt,
    }

    jobPostingRows.push(row)
    legacyJobLinks.push({
      legacyEntityId: job.legacyEntityId,
      currentEntityId: row.id,
    })
    summary.importedJobs += 1
    if (status === 'published') {
      summary.importedPublishedJobs += 1
    }
    countKey(summary.statusCounts, status)
  }

  return { jobPostingRows, legacyJobLinks, summary }
}
