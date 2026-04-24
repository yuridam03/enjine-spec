function asNonNegativeInt(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.trunc(value))
}

function ratio(numerator, denominator) {
  if (denominator <= 0) return null
  return Number((numerator / denominator).toFixed(4))
}

function sortCounts(counts) {
  return Object.fromEntries(
    Object.entries(counts)
      .filter(([, count]) => count > 0)
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])),
  )
}

export function buildCompanyStructuredCoverageBaseline({ auditSummary, sourceMissingSummary = null }) {
  const rawSourceTotal = asNonNegativeInt(auditSummary?.totalLegacyCompanies)
  const rawCurrentMatchedRows = asNonNegativeInt(auditSummary?.currentMatchedRows)

  const categoryCounts = sourceMissingSummary?.categoryCounts
    ? sortCounts(sourceMissingSummary.categoryCounts)
    : {}

  const derivedExcludedTotal =
    Object.keys(categoryCounts).length > 0
      ? Object.values(categoryCounts).reduce((sum, count) => sum + asNonNegativeInt(count), 0)
      : asNonNegativeInt(auditSummary?.confidence?.source_missing)

  const excludedByCategory =
    Object.keys(categoryCounts).length > 0
      ? categoryCounts
      : derivedExcludedTotal > 0
        ? { source_missing_or_unusable: derivedExcludedTotal }
        : {}

  const effectiveCoveragePopulation = Math.max(rawSourceTotal - derivedExcludedTotal, 0)
  const effectiveConfidence = {
    high: asNonNegativeInt(auditSummary?.confidence?.high),
    medium: asNonNegativeInt(auditSummary?.confidence?.medium),
    low: asNonNegativeInt(auditSummary?.confidence?.low),
  }
  const effectiveRowCoverage = {
    address_fully_structured: asNonNegativeInt(auditSummary?.rowCoverage?.address_fully_structured),
    contact_fully_structured: asNonNegativeInt(auditSummary?.rowCoverage?.contact_fully_structured),
    partial_structured: asNonNegativeInt(auditSummary?.rowCoverage?.partial_structured),
    fallback_only: asNonNegativeInt(auditSummary?.rowCoverage?.fallback_only),
  }

  return {
    rawSourceTotal,
    rawCurrentMatchedRows,
    excludedFromEffectiveCoverage: {
      total: derivedExcludedTotal,
      byCategory: excludedByCategory,
    },
    effectiveCoveragePopulation,
    effectiveConfidence,
    effectiveRowCoverage,
    effectiveRates: {
      high_confidence: ratio(effectiveConfidence.high, effectiveCoveragePopulation),
      medium_or_better: ratio(
        effectiveConfidence.high + effectiveConfidence.medium,
        effectiveCoveragePopulation,
      ),
      address_fully_structured: ratio(
        effectiveRowCoverage.address_fully_structured,
        effectiveCoveragePopulation,
      ),
      contact_fully_structured: ratio(
        effectiveRowCoverage.contact_fully_structured,
        effectiveCoveragePopulation,
      ),
    },
  }
}
