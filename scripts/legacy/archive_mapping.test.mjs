import test from 'node:test'
import assert from 'node:assert/strict'
import { buildArchiveEntityRow, classifyRootKind, defaultIncludedRootKinds } from './archive_mapping.mjs'
import { stableId } from './core_migration_mapping.mjs'

test('classifyRootKind follows legacy inventory decisions', () => {
  assert.equal(classifyRootKind('companies'), 'core_migration')
  assert.equal(classifyRootKind('broadcasts'), 'archive_only')
  assert.equal(classifyRootKind('logs'), 'ignore')
  assert(defaultIncludedRootKinds().includes('companies'))
  assert(!defaultIncludedRootKinds().includes('logs'))
})

test('buildArchiveEntityRow links imported company descendants to current company', () => {
  const currentCompanyId = stableId('cmp', 'legacy-company:legacy-company-1')
  const row = buildArchiveEntityRow(
    {
      rootKind: 'companies',
      rootId: 'legacy-company-1',
      entityKind: 'reports',
      entityId: 'report-1',
      pathSegments: [
        { kind: 'companies', id: 'legacy-company-1' },
        { kind: 'reports', id: 'report-1' },
      ],
      depth: 2,
      isRoot: false,
      classification: 'core_migration',
      payload: { title: '報告書' },
      source: { shard: 'output-1', offset: 10 },
    },
    {
      importRunId: 'run-1',
      linkSets: { companyIds: new Set([currentCompanyId]), projectIds: new Set() },
    },
  )

  assert.equal(row.current_entity_type, 'company')
  assert.equal(row.current_entity_id, currentCompanyId)
  assert.equal(row.path, 'companies/legacy-company-1/reports/report-1')
})

test('buildArchiveEntityRow skips ignore roots', () => {
  const row = buildArchiveEntityRow(
    {
      rootKind: 'logs',
      rootId: 'log-1',
      entityKind: 'logs',
      entityId: 'log-1',
      pathSegments: [{ kind: 'logs', id: 'log-1' }],
      depth: 1,
      isRoot: true,
      classification: 'ignore',
      payload: {},
      source: { shard: 'output-1', offset: 10 },
    },
    {
      importRunId: 'run-1',
      linkSets: { companyIds: new Set(), projectIds: new Set() },
    },
  )

  assert.equal(row, null)
})
