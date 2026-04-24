function sortCounts(counts) {
  return Object.fromEntries(
    Object.entries(counts ?? {})
      .filter(([, count]) => typeof count === 'number' && Number.isFinite(count) && count > 0)
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])),
  )
}

function compareCountMaps(left, right) {
  const keys = new Set([
    ...Object.keys(left ?? {}),
    ...Object.keys(right ?? {}),
  ])
  const diff = {}

  for (const key of [...keys].sort()) {
    const leftValue = Number(left?.[key] ?? 0)
    const rightValue = Number(right?.[key] ?? 0)
    if (leftValue === rightValue) continue
    diff[key] = {
      left: leftValue,
      right: rightValue,
      delta: rightValue - leftValue,
    }
  }

  return {
    matches: Object.keys(diff).length === 0,
    diff,
  }
}

function getCoreSummary(report, phase) {
  if (phase === 'dry') {
    return report?.dryRun?.core ?? null
  }
  if (phase === 'apply') {
    return report?.applyRun?.core?.summary ?? null
  }
  return null
}

function getReasonMap(report, phase, category) {
  return getCoreSummary(report, phase)?.skipped?.[category] ?? {}
}

export function buildSkipDeterminismSummary({ currentReport, baselineReport = null }) {
  const baselineCompanyReasons =
    getReasonMap(baselineReport, 'apply', 'companyReasons') ||
    getReasonMap(baselineReport, 'dry', 'companyReasons')
  const baselineProjectReasons =
    getReasonMap(baselineReport, 'apply', 'projectReasons') ||
    getReasonMap(baselineReport, 'dry', 'projectReasons')

  const dryCompanyReasons = getReasonMap(currentReport, 'dry', 'companyReasons')
  const applyCompanyReasons = getReasonMap(currentReport, 'apply', 'companyReasons')
  const dryProjectReasons = getReasonMap(currentReport, 'dry', 'projectReasons')
  const applyProjectReasons = getReasonMap(currentReport, 'apply', 'projectReasons')

  return {
    companyReasons: {
      baseline: sortCounts(baselineCompanyReasons),
      dryRun: sortCounts(dryCompanyReasons),
      applyRun: sortCounts(applyCompanyReasons),
      dryVsApply: compareCountMaps(dryCompanyReasons, applyCompanyReasons),
      baselineVsDry: compareCountMaps(baselineCompanyReasons, dryCompanyReasons),
      baselineVsApply: compareCountMaps(baselineCompanyReasons, applyCompanyReasons),
    },
    projectReasons: {
      baseline: sortCounts(baselineProjectReasons),
      dryRun: sortCounts(dryProjectReasons),
      applyRun: sortCounts(applyProjectReasons),
      dryVsApply: compareCountMaps(dryProjectReasons, applyProjectReasons),
      baselineVsDry: compareCountMaps(baselineProjectReasons, dryProjectReasons),
      baselineVsApply: compareCountMaps(baselineProjectReasons, applyProjectReasons),
    },
  }
}

export function buildStructuredFieldsReimportSummary({
  currentReport,
  beforeAuditSummary,
  afterAuditSummary,
  baselineReport = null,
}) {
  const skipDeterminism = buildSkipDeterminismSummary({
    currentReport,
    baselineReport,
  })

  const beforeCoverage = beforeAuditSummary?.summary?.coverageBaseline ?? null
  const afterCoverage = afterAuditSummary?.summary?.coverageBaseline ?? null
  const beforeAudit = beforeAuditSummary?.summary?.audit ?? null
  const afterAudit = afterAuditSummary?.summary?.audit ?? null

  const blockers = []

  if (currentReport?.status !== 'ok') {
    blockers.push(`bulk report status is ${currentReport?.status ?? 'unknown'}`)
  }
  if (!skipDeterminism.companyReasons.dryVsApply.matches) {
    blockers.push('company skip reasons differ between dry-run and apply')
  }
  if (!skipDeterminism.projectReasons.dryVsApply.matches) {
    blockers.push('project skip reasons differ between dry-run and apply')
  }
  if (
    afterCoverage &&
    afterCoverage.effectiveCoveragePopulation !== afterCoverage.effectiveConfidence.high
  ) {
    blockers.push('effective coverage is not fully high-confidence after import')
  }

  return {
    generatedAt: new Date().toISOString(),
    status: blockers.length === 0 ? 'ok' : 'review_required',
    bulkImportStatus: currentReport?.status ?? 'unknown',
    importer: {
      dryRunCore: getCoreSummary(currentReport, 'dry'),
      applyRunCore: getCoreSummary(currentReport, 'apply'),
    },
    structuredFields: {
      beforeCoverageBaseline: beforeCoverage,
      afterCoverageBaseline: afterCoverage,
      beforeAudit,
      afterAudit,
    },
    skipDeterminism,
    goNoGo: {
      ok: blockers.length === 0,
      blockers,
    },
  }
}
