import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildImportedTargetSets,
  classifyPreservedCurrentRows,
  buildResetSummary,
  buildCleanCutoverSummary,
} from './full_firestore_clean_rehearsal_helpers.mjs'

test('classifyPreservedCurrentRows keeps only external rows attached to imported targets', () => {
  const importedTargets = buildImportedTargetSets({
    companyRows: [{ id: 'cmp_imported' }],
    userRows: [{ id: 'usr_imported' }],
    projectRows: [{ id: 'prj_imported' }],
    jobPostingRows: [{ id: 'jpst_imported' }],
  })

  const preserved = classifyPreservedCurrentRows({
    currentUsers: [
      { id: 'usr_imported', company_id: 'cmp_imported' },
      { id: 'usr_manual', company_id: 'cmp_imported' },
      { id: 'usr_elsewhere', company_id: 'cmp_elsewhere' },
    ],
    currentProjects: [
      { id: 'prj_imported', company_id: 'cmp_imported', created_by_user_id: 'usr_imported' },
      { id: 'prj_manual_company', company_id: 'cmp_imported', created_by_user_id: 'usr_manual' },
      { id: 'prj_manual_creator', company_id: 'cmp_elsewhere', created_by_user_id: 'usr_imported' },
      { id: 'prj_elsewhere', company_id: 'cmp_elsewhere', created_by_user_id: 'usr_manual' },
    ],
    currentJobPostings: [
      { id: 'jpst_imported', company_id: 'cmp_imported' },
      { id: 'jpst_manual', company_id: 'cmp_imported' },
      { id: 'jpst_elsewhere', company_id: 'cmp_elsewhere' },
    ],
    importedTargets,
  })

  assert.deepEqual(
    preserved.users.map((row) => row.id),
    ['usr_manual'],
  )
  assert.deepEqual(
    preserved.projects.map((row) => row.id).sort(),
    ['prj_manual_company', 'prj_manual_creator'],
  )
  assert.deepEqual(
    preserved.jobPostings.map((row) => row.id),
    ['jpst_manual'],
  )
})

test('buildResetSummary reports blockers when preserved rows have dependents', () => {
  const summary = buildResetSummary({
    importedCounts: { companies: 1 },
    currentTotals: { companies: 2 },
    preservedRows: { users: [{ id: 'usr_manual' }], projects: [], jobPostings: [] },
    dependentCounts: { messages: 2, chatRooms: 0 },
    archiveCounts: { legacyEntities: 10, legacyImportRuns: 1 },
  })

  assert.equal(summary.status, 'review_required')
  assert.equal(summary.goNoGo.ok, false)
  assert.ok(summary.goNoGo.blockers[0].includes('messages=2'))
})

test('buildCleanCutoverSummary stays ok when reset, bulk, restore, and coverage are clean', () => {
  const summary = buildCleanCutoverSummary({
    resetSummary: { goNoGo: { ok: true, blockers: [] } },
    resetApplySummary: { applied: true },
    bulkReport: { status: 'ok' },
    afterAuditSummary: {
      summary: {
        coverageBaseline: {
          effectiveCoveragePopulation: 1712,
          effectiveConfidence: { high: 1712, medium: 0, low: 0 },
        },
      },
    },
    restoreSummary: { status: 'ok' },
  })

  assert.equal(summary.status, 'ok')
  assert.equal(summary.goNoGo.ok, true)
  assert.deepEqual(summary.goNoGo.blockers, [])
})
