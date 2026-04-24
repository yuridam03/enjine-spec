import {
  deriveCurrentCompanyAuditRow,
  deriveLegacyCompanyAuditRow,
} from './company_structured_audit_helpers.mjs'

const SOURCE_FIELDS = [
  'postal_code',
  'prefecture',
  'street_address',
  'contact_phone',
  'contact_email',
  'contact_person',
]

function isDefaultFallbackAddress(value) {
  return value === '住所未設定'
}

function generatedContactFallback(companyName) {
  return `担当: ${companyName} 担当`
}

function isDefaultFallbackContact(value, companyName) {
  return value === '連絡先未設定' || value === generatedContactFallback(companyName)
}

function hasAnySourceRaw(sourceRow) {
  return SOURCE_FIELDS.some((field) => Boolean(sourceRow.sourceRaw[field]))
}

function sourceComparableCount(sourceRow) {
  return SOURCE_FIELDS.filter((field) => Boolean(sourceRow.sourceNormalized[field])).length
}

function isMeaningfulCurrentValue(field, value, companyName) {
  if (!value) return false
  if (field === 'street_address' && isDefaultFallbackAddress(value)) return false
  if (field === 'contact_person' && value === `${companyName} 担当`) return false
  return true
}

function collectCurrentStructuredSignals(currentRow, companyName) {
  const fields = [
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

  return fields.filter((field) =>
    isMeaningfulCurrentValue(field, currentRow.currentRaw[field], companyName)
  )
}

function collectFallbackSignals(sourceRow, currentRow) {
  const signals = []

  if (sourceRow.fallback.address && !isDefaultFallbackAddress(sourceRow.fallback.address)) {
    signals.push('source_fallback_address')
  }
  if (
    sourceRow.fallback.contact_info &&
    !isDefaultFallbackContact(sourceRow.fallback.contact_info, sourceRow.name)
  ) {
    signals.push('source_fallback_contact')
  }

  if (!currentRow) return signals

  if (currentRow.fallback.address && !isDefaultFallbackAddress(currentRow.fallback.address)) {
    signals.push('current_fallback_address')
  }
  if (
    currentRow.fallback.contact_info &&
    !isDefaultFallbackContact(currentRow.fallback.contact_info, sourceRow.name)
  ) {
    signals.push('current_fallback_contact')
  }

  return signals
}

export function classifySourceMissingRow(sourceRow, currentRow) {
  const comparable = sourceComparableCount(sourceRow)
  if (comparable > 0) return null

  const sourceBlank = !hasAnySourceRaw(sourceRow)
  const fallbackSignals = collectFallbackSignals(sourceRow, currentRow)

  if (!currentRow) {
    return {
      category: sourceBlank ? 'source_blank_missing_current_row' : 'source_unusable_missing_current_row',
      sourceBlank,
      sourceComparable: comparable,
      currentPresent: false,
      structuredSignals: [],
      fallbackSignals,
      recommendedAction: 'skip_or_manual_review_only',
    }
  }

  const structuredSignals = collectCurrentStructuredSignals(currentRow, sourceRow.name)

  if (structuredSignals.length > 0 || fallbackSignals.length > 0) {
    return {
      category: sourceBlank
        ? 'source_blank_current_review_required'
        : 'source_unusable_current_review_required',
      sourceBlank,
      sourceComparable: comparable,
      currentPresent: true,
      structuredSignals,
      fallbackSignals,
      recommendedAction:
        structuredSignals.length > 0 ? 'review_current_data_for_possible_salvage' : 'review_fallback_text',
    }
  }

  return {
    category: sourceBlank ? 'source_blank_current_placeholder_only' : 'source_unusable_current_placeholder_only',
    sourceBlank,
    sourceComparable: comparable,
    currentPresent: true,
    structuredSignals,
    fallbackSignals,
    recommendedAction: 'archive_or_leave_as_placeholder',
  }
}

function pushLimited(list, value, limit) {
  if (list.length < limit) list.push(value)
}

export function analyzeCompanySourceMissingTriage({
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

  const counts = {
    total_source_missing: 0,
    source_blank: 0,
    source_unusable: 0,
    missing_current_row: 0,
    current_present: 0,
    placeholder_only_current: 0,
    review_required_current: 0,
  }

  const categoryCounts = {}
  const currentMissingSample = []
  const placeholderOnlySample = []
  const reviewRequiredSample = []

  for (const item of legacyCompanies) {
    const sourceRow = deriveLegacyCompanyAuditRow(item)
    const currentRow = currentMap.get(sourceRow.currentId) ?? null
    const triage = classifySourceMissingRow(sourceRow, currentRow)
    if (!triage) continue

    counts.total_source_missing += 1
    if (triage.sourceBlank) counts.source_blank += 1
    else counts.source_unusable += 1
    if (triage.currentPresent) counts.current_present += 1
    else counts.missing_current_row += 1

    if (triage.category.endsWith('placeholder_only')) counts.placeholder_only_current += 1
    if (triage.category.endsWith('review_required')) counts.review_required_current += 1

    categoryCounts[triage.category] = (categoryCounts[triage.category] || 0) + 1

    const rowPayload = {
      legacyId: sourceRow.legacyId,
      currentId: sourceRow.currentId,
      companyName: sourceRow.name,
      category: triage.category,
      recommendedAction: triage.recommendedAction,
      sourceBlank: triage.sourceBlank,
      sourceComparable: triage.sourceComparable,
      source: {
        raw: sourceRow.sourceRaw,
        fallback: sourceRow.fallback,
      },
      current: currentRow
        ? {
            raw: currentRow.currentRaw,
            fallback: currentRow.fallback,
          }
        : null,
      structuredSignals: triage.structuredSignals,
      fallbackSignals: triage.fallbackSignals,
    }

    if (!triage.currentPresent) pushLimited(currentMissingSample, rowPayload, sampleLimit)
    else if (triage.category.endsWith('placeholder_only'))
      pushLimited(placeholderOnlySample, rowPayload, sampleLimit)
    else pushLimited(reviewRequiredSample, rowPayload, sampleLimit)
  }

  return {
    summary: {
      counts,
      categoryCounts: Object.fromEntries(
        Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])
      ),
    },
    currentMissingSample,
    placeholderOnlySample,
    reviewRequiredSample,
  }
}
