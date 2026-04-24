import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  extractJsonDocuments,
  mergeMediaDecisionRows,
  runBulkImportCutover,
} from './bulk_import_cutover_rehearsal.mjs'

async function writeNdjson(filePath, rows) {
  await writeFile(filePath, rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8')
}

function getFlagValue(args, flag) {
  const index = args.indexOf(flag)
  return index >= 0 ? args[index + 1] : null
}

test('extractJsonDocuments parses multiple pretty-printed JSON payloads', () => {
  const stdout = `{
  "summary": true
}
{
  "applied": true,
  "count": 3
}
`

  assert.deepEqual(extractJsonDocuments(stdout), [
    { summary: true },
    { applied: true, count: 3 },
  ])
})

test('mergeMediaDecisionRows lets rescue output override failed copy rows', async () => {
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'task67-merge-'))
  const copyPath = path.join(workDir, 'copy.ndjson')
  const rescuePath = path.join(workDir, 'rescue.ndjson')
  const mergedPath = path.join(workDir, 'merged.ndjson')

  await writeNdjson(copyPath, [
    {
      id: 'copied-logo',
      currentEntityType: 'company',
      currentEntityId: 'cmp_1',
      sourceHint: 'company_logo',
      sourceUrl: 'https://legacy.example/logo.png',
      replacementUrl: 'https://owned.example/logo.png',
      copyStatus: 'copied',
    },
    {
      id: 'failed-logo',
      currentEntityType: 'company',
      currentEntityId: 'cmp_2',
      sourceHint: 'company_logo',
      sourceUrl: 'https://legacy.example/bad.docx',
      copyStatus: 'failed',
    },
  ])
  await writeNdjson(rescuePath, [
    {
      id: 'failed-logo',
      currentEntityType: 'company',
      currentEntityId: 'cmp_2',
      sourceHint: 'company_logo',
      sourceUrl: 'https://legacy.example/bad.docx',
      copyStatus: 'failed',
      rescueStatus: 'skipped',
      rescueClass: 'non_image',
    },
  ])

  const mergedRows = await mergeMediaDecisionRows({
    copyPath,
    rescuePath,
    outputPath: mergedPath,
  })
  const mergedText = await readFile(mergedPath, 'utf8')

  assert.equal(mergedRows.length, 2)
  assert.equal(mergedRows[0].id, 'copied-logo')
  assert.equal(mergedRows[1].id, 'failed-logo')
  assert.equal(mergedRows[1].rescueClass, 'non_image')
  assert.equal(mergedText.trim().split('\n').length, 2)
})

test('runBulkImportCutover executes the planned order and captures residual issues', async () => {
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'task67-run-'))
  const executedLabels = []
  const sourceDirByLabel = new Map()

  const commandRunner = async ({ label, args }) => {
    executedLabels.push(label)
    if (label === 'jobs.dry' || label === 'jobs.apply') {
      sourceDirByLabel.set(label, getFlagValue(args, '--source-dir'))
    }

    switch (label) {
      case 'core.dry':
        return {
          documents: [
            {
              fixers: { remainingCount: 0, appliedCount: 2 },
              issueSamples: { remaining: [], transformed: [] },
            },
          ],
        }
      case 'core.apply':
        return {
          documents: [
            {
              fixers: { remainingCount: 0, appliedCount: 2 },
              issueSamples: { remaining: [], transformed: [] },
            },
            {
              applied: true,
              companies: 1714,
              users: 1714,
              projects: 701,
              prunedUsers: 0,
            },
          ],
        }
      case 'archive.dry':
        return {
          documents: [
            {
              totalRecords: 127204,
              uniqueRecords: 127179,
              linkedCounts: { company: 1714, project: 701 },
            },
          ],
        }
      case 'archive.apply':
        return {
          documents: [
            {
              totalRecords: 127204,
              uniqueRecords: 127179,
              linkedCounts: { company: 1714, project: 701 },
            },
            {
              applied: true,
              runId: 'legacy-archive-20260327010000',
              totalRecords: 127204,
            },
          ],
        }
      case 'jobs.dry':
        return {
          documents: [
            {
              sourceJobs: 2374,
              importedJobs: 2281,
              skipped: {
                unresolved_company: 91,
                missing_title: 2,
              },
            },
          ],
        }
      case 'jobs.apply':
        return {
          documents: [
            {
              sourceJobs: 2374,
              importedJobs: 2281,
              skipped: {
                unresolved_company: 91,
                missing_title: 2,
              },
            },
            {
              applied: true,
              jobPostings: 2281,
              prunedJobPostings: 0,
            },
          ],
        }
      case 'media.manifest.dry':
      case 'media.manifest.apply':
        await writeNdjson(getFlagValue(args, '--output'), [
          { id: 'copied-logo' },
          { id: 'failed-logo' },
        ])
        return {
          documents: [
            {
              manifestRows: 2,
              sourceHintCounts: {
                company_logo: 2,
              },
            },
          ],
        }
      case 'media.copy.dry':
      case 'media.copy.apply':
        await writeNdjson(getFlagValue(args, '--output'), [
          {
            id: 'copied-logo',
            currentEntityType: 'company',
            currentEntityId: 'cmp_1',
            sourceHint: 'company_logo',
            sourceUrl: 'https://legacy.example/logo.png',
            replacementUrl: 'https://owned.example/logo.png',
            copyStatus: 'copied',
          },
          {
            id: 'failed-logo',
            currentEntityType: 'company',
            currentEntityId: 'cmp_2',
            sourceHint: 'company_logo',
            sourceUrl: 'https://legacy.example/bad.docx',
            copyStatus: 'failed',
          },
        ])
        return {
          documents: [
            {
              rows: 2,
              copyStatusCounts: {
                copied: 1,
                failed: 1,
              },
            },
          ],
        }
      case 'media.rescue.dry':
      case 'media.rescue.apply':
        await writeNdjson(getFlagValue(args, '--output'), [
          {
            id: 'failed-logo',
            currentEntityType: 'company',
            currentEntityId: 'cmp_2',
            sourceHint: 'company_logo',
            sourceUrl: 'https://legacy.example/bad.docx',
            copyStatus: 'failed',
            rescueStatus: 'skipped',
            rescueClass: 'non_image',
          },
        ])
        return {
          documents: [
            {
              rows: 1,
              rescueStatusCounts: {
                skipped: 1,
              },
              rescueClassCounts: {
                non_image: 1,
              },
            },
          ],
        }
      case 'media.apply.dry':
        return {
          documents: [
            {
              companyIds: 2,
              rowsConsidered: 2,
              updates: 1,
              apply: false,
            },
          ],
        }
      case 'media.apply.apply':
        return {
          documents: [
            {
              companyIds: 2,
              rowsConsidered: 2,
              updates: 1,
              apply: true,
            },
          ],
        }
      case 'reconciliation': {
        const outputPath = getFlagValue(args, '--output')
        const baseReport = {
          currentCounts: {
            companies: 1716,
            projects: 875,
            jobPostings: 2281,
          },
          archive: {
            legacyEntities: 127179,
          },
          routeChecks: [
            { route: '/companies', status: 200 },
            { route: '/job-postings/jpst_1', status: 500 },
          ],
        }
        await writeFile(outputPath, JSON.stringify(baseReport, null, 2) + '\n', 'utf8')
        return { documents: [baseReport] }
      }
      default:
        throw new Error(`unexpected label: ${label}`)
    }
  }

  const report = await runBulkImportCutover(
    {
      apply: true,
      sourceDir: 'tmp/legacy-export-full',
      archiveInput: 'tmp/legacy-archive/entities.ndjson',
      outputDir: workDir,
      appBaseUrl: 'https://enjine-test.yumeno-marketing.jp',
    },
    {
      commandRunner,
      contaminationScanner: async () => ({
        totalHits: 0,
        tables: {
          companies: { rowsWithHits: 0, sample: [] },
          projects: { rowsWithHits: 0, sample: [] },
          job_postings: { rowsWithHits: 0, sample: [] },
          users: { rowsWithHits: 0, sample: [] },
        },
      }),
    },
  )

  assert.deepEqual(executedLabels, [
    'core.dry',
    'core.apply',
    'jobs.dry',
    'jobs.apply',
    'archive.dry',
    'archive.apply',
    'media.manifest.dry',
    'media.copy.dry',
    'media.rescue.dry',
    'media.apply.dry',
    'media.manifest.apply',
    'media.copy.apply',
    'media.rescue.apply',
    'media.apply.apply',
    'reconciliation',
  ])
  assert.equal(sourceDirByLabel.get('jobs.dry'), 'tmp/legacy-export-full')
  assert.equal(sourceDirByLabel.get('jobs.apply'), 'tmp/legacy-export-full')
  assert.equal(report.status, 'ok')
  assert.equal(report.contaminationScan.totalHits, 0)
  assert.equal(report.residualIssues.dataOrigin.length, 2)
  assert.equal(report.residualIssues.pureUi.length, 1)
  assert.match(report.residualIssues.dataOrigin[0].summary, /legacy jobs/)
  assert.match(report.residualIssues.dataOrigin[1].summary, /non-image/)
  assert.match(report.residualIssues.pureUi[0].summary, /route check failed/)
})

test('runBulkImportCutover stops before apply when blocking dry-run issues remain', async () => {
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'task67-abort-'))
  const executedLabels = []

  const report = await runBulkImportCutover(
    {
      apply: true,
      sourceDir: 'tmp/legacy-export-full',
      archiveInput: 'tmp/legacy-archive/entities.ndjson',
      outputDir: workDir,
      appBaseUrl: 'https://enjine-test.yumeno-marketing.jp',
    },
    {
      commandRunner: async ({ label }) => {
        executedLabels.push(label)
        if (label !== 'core.dry') {
          throw new Error(`unexpected execution after abort: ${label}`)
        }
        return {
          documents: [
            {
              fixers: { remainingCount: 1, appliedCount: 0 },
              issueSamples: {
                remaining: [{ id: 'encoded_company_specialties', count: 1 }],
                transformed: [],
              },
            },
          ],
        }
      },
      contaminationScanner: async () => ({
        totalHits: 0,
        tables: {},
      }),
    },
  )

  assert.deepEqual(executedLabels, ['core.dry'])
  assert.equal(report.status, 'aborted')
  assert.equal(report.abortConditions.some((condition) => condition.blocking && condition.triggered), true)
})

test('runBulkImportCutover dry-run does not treat planned media copies as residual legacy exceptions', async () => {
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'task67-dry-media-'))

  const report = await runBulkImportCutover(
    {
      apply: false,
      sourceDir: 'tmp/legacy-export-full',
      archiveInput: 'tmp/legacy-archive/entities.ndjson',
      outputDir: workDir,
      appBaseUrl: 'https://enjine-test.yumeno-marketing.jp',
    },
    {
      commandRunner: async ({ label, args }) => {
        switch (label) {
          case 'core.dry':
            return {
              documents: [
                {
                  fixers: { remainingCount: 0, appliedCount: 0 },
                  issueSamples: { remaining: [], transformed: [] },
                },
              ],
            }
          case 'jobs.dry':
            return {
              documents: [
                {
                  sourceJobs: 1,
                  importedJobs: 1,
                  skipped: {},
                },
              ],
            }
          case 'archive.dry':
            return {
              documents: [
                {
                  totalRecords: 3,
                  uniqueRecords: 3,
                  linkedCounts: { company: 1, project: 1 },
                },
              ],
            }
          case 'media.manifest.dry':
            await writeNdjson(getFlagValue(args, '--output'), [{ id: 'planned-logo' }])
            return {
              documents: [
                {
                  manifestRows: 1,
                  sourceHintCounts: {
                    company_logo: 1,
                  },
                },
              ],
            }
          case 'media.copy.dry':
            await writeNdjson(getFlagValue(args, '--output'), [
              {
                id: 'planned-logo',
                currentEntityType: 'company',
                currentEntityId: 'cmp_1',
                sourceHint: 'company_logo',
                sourceUrl: 'https://legacy.example/logo.png',
                copyStatus: 'planned',
              },
            ])
            return {
              documents: [
                {
                  rows: 1,
                  copyStatusCounts: {
                    planned: 1,
                  },
                },
              ],
            }
          case 'media.rescue.dry':
            await writeNdjson(getFlagValue(args, '--output'), [])
            return {
              documents: [
                {
                  rows: 0,
                  rescueStatusCounts: {},
                  rescueClassCounts: {},
                },
              ],
            }
          case 'media.apply.dry':
            return {
              documents: [
                {
                  companyIds: 1,
                  rowsConsidered: 1,
                  updates: 0,
                  apply: false,
                },
              ],
            }
          case 'reconciliation': {
            const outputPath = getFlagValue(args, '--output')
            const baseReport = {
              currentCounts: {
                companies: 1,
                projects: 1,
                jobPostings: 1,
              },
              archive: {
                legacyEntities: 3,
              },
              routeChecks: [{ route: '/companies', status: 200 }],
            }
            await writeFile(outputPath, JSON.stringify(baseReport, null, 2) + '\n', 'utf8')
            return { documents: [baseReport] }
          }
          default:
            throw new Error(`unexpected label: ${label}`)
        }
      },
      contaminationScanner: async () => ({
        totalHits: 0,
        tables: {},
      }),
    },
  )

  assert.equal(report.status, 'ok')
  assert.equal(report.dryRun.media.remainingLegacyExceptions.rows, 0)
  assert.deepEqual(report.residualIssues.dataOrigin, [])
})
