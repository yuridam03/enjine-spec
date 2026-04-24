function toSortedObject(entries) {
  return Object.fromEntries(
    [...entries].sort((left, right) => left[0].localeCompare(right[0])),
  )
}

export function buildImportedTargetSets({
  companyRows = [],
  userRows = [],
  projectRows = [],
  jobPostingRows = [],
}) {
  return {
    companyIds: new Set(companyRows.map((row) => row.id)),
    userIds: new Set(userRows.map((row) => row.id)),
    projectIds: new Set(projectRows.map((row) => row.id)),
    jobPostingIds: new Set(jobPostingRows.map((row) => row.id)),
  }
}

export function classifyPreservedCurrentRows({
  currentUsers = [],
  currentProjects = [],
  currentJobPostings = [],
  importedTargets,
}) {
  const preservedUsers = currentUsers.filter(
    (row) =>
      importedTargets.userIds.has(row.id) === false &&
      importedTargets.companyIds.has(row.company_id),
  )

  const preservedProjects = currentProjects.filter(
    (row) =>
      importedTargets.projectIds.has(row.id) === false &&
      (importedTargets.companyIds.has(row.company_id) ||
        importedTargets.userIds.has(row.created_by_user_id)),
  )

  const preservedJobPostings = currentJobPostings.filter(
    (row) =>
      importedTargets.jobPostingIds.has(row.id) === false &&
      importedTargets.companyIds.has(row.company_id),
  )

  return {
    users: preservedUsers,
    projects: preservedProjects,
    jobPostings: preservedJobPostings,
  }
}

export function buildResetSummary({
  importedCounts,
  currentTotals,
  preservedRows,
  dependentCounts,
  archiveCounts,
}) {
  const blockers = []
  const nonZeroDependents = Object.entries(dependentCounts ?? {}).filter(([, count]) => count > 0)
  if (nonZeroDependents.length > 0) {
    blockers.push(
      `preserved current rows have dependent data: ${nonZeroDependents
        .map(([key, count]) => `${key}=${count}`)
        .join(', ')}`,
    )
  }

  return {
    status: blockers.length === 0 ? 'ok' : 'review_required',
    importedCounts,
    currentTotals,
    preservedRows: {
      users: preservedRows.users.length,
      projects: preservedRows.projects.length,
      jobPostings: preservedRows.jobPostings.length,
      sample: {
        users: preservedRows.users.slice(0, 10),
        projects: preservedRows.projects.slice(0, 10),
        jobPostings: preservedRows.jobPostings.slice(0, 10),
      },
    },
    dependentCounts: toSortedObject(Object.entries(dependentCounts ?? {})),
    archiveCounts,
    goNoGo: {
      ok: blockers.length === 0,
      blockers,
    },
  }
}

export function buildCleanCutoverSummary({
  resetSummary,
  resetApplySummary,
  bulkReport,
  afterAuditSummary,
  restoreSummary,
}) {
  const coverageBaseline = afterAuditSummary?.summary?.coverageBaseline ?? null
  const blockers = []

  if (resetSummary?.goNoGo?.ok === false) {
    blockers.push(...(resetSummary.goNoGo.blockers ?? []))
  }
  if (bulkReport?.status !== 'ok') {
    blockers.push(`bulk cutover status is ${bulkReport?.status ?? 'unknown'}`)
  }
  if ((restoreSummary?.status ?? 'ok') !== 'ok') {
    blockers.push(`preserved current restore status is ${restoreSummary?.status ?? 'unknown'}`)
  }
  if (
    coverageBaseline &&
    coverageBaseline.effectiveCoveragePopulation !== coverageBaseline.effectiveConfidence.high
  ) {
    blockers.push('company structured coverage is not fully high-confidence after clean rehearsal')
  }

  return {
    generatedAt: new Date().toISOString(),
    status: blockers.length === 0 ? 'ok' : 'review_required',
    reset: {
      plan: resetSummary,
      apply: resetApplySummary,
    },
    bulkImport: bulkReport,
    companyAudit: afterAuditSummary,
    preservedCurrentRestore: restoreSummary,
    goNoGo: {
      ok: blockers.length === 0,
      blockers,
    },
  }
}
