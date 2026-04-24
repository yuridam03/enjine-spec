import test from 'node:test'
import assert from 'node:assert/strict'

import {
  detectTransformedCoreIssues,
  runCoreMigrationKnownFixers,
} from './core_migration_issue_registry.mjs'
import { transformLegacyCore } from './core_migration_mapping.mjs'

const ENCODED = '6a046a0072007a281a0e636976696c416e645075626c696320002a141a12e6b091e99693e585ace585b1e4b8a1e696b97a361a1c6e6577436f6e737472756374696f6e416e6452656d6f64656c696e6720002a141a12e696b0e7af89e694b9e4bfaee4b8a1e696b9820100'

test('runCoreMigrationKnownFixers removes encoded company specialty garbage', () => {
  const source = {
    companies: [
      {
        id: 'company-1',
        properties: {
          name: 'テスト建設',
          constructionType: ['電気工事'],
          constructionWorkDistinction: ENCODED,
          mainConstruction: '配線工事',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  }

  const fixed = runCoreMigrationKnownFixers(source, { autoFixKnown: true })

  assert.equal(fixed.detectedIssues.length, 1)
  assert.equal(fixed.appliedFixes.length, 1)
  assert.equal(fixed.remainingIssues.length, 0)
  assert.equal(
    fixed.sourceBundle.companies[0].properties.constructionWorkDistinction,
    '',
  )

  const transformed = transformLegacyCore(fixed.sourceBundle)
  assert.equal(transformed.companyRows[0].specialties, '電気工事 / 配線工事')
  assert.deepEqual(detectTransformedCoreIssues(transformed), [])
})

test('runCoreMigrationKnownFixers reports remaining issues when auto-fix is disabled', () => {
  const source = {
    companies: [
      {
        id: 'company-2',
        properties: {
          name: '別会社',
          constructionWorkDistinction: ENCODED,
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  }

  const fixed = runCoreMigrationKnownFixers(source, { autoFixKnown: false })
  assert.equal(fixed.appliedFixes.length, 0)
  assert.equal(fixed.remainingIssues.length, 1)
  assert.equal(fixed.remainingIssues[0].id, 'encoded_company_specialties')
})

test('runCoreMigrationKnownFixers removes encoded project categories', () => {
  const source = {
    companies: [
      {
        id: 'company-3',
        properties: {
          name: '案件会社',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [
      {
        id: 'collab-3',
        properties: {
          companyId: 'company-3',
          title: '設備工事募集',
          content: 'カテゴリ汚染の修復確認',
          constructionType: ['設備工事'],
          constructionWorkDistinction: ENCODED,
          requiredQualifications: ['高所作業車'],
          qualifications: ENCODED,
          status: 'publish',
          createdAt: 1710000000000000,
        },
      },
    ],
    projects: [],
    jobs: [],
  }

  const fixed = runCoreMigrationKnownFixers(source, { autoFixKnown: true })
  assert.equal(fixed.remainingIssues.length, 0)
  assert.equal(fixed.summary.detectedIssueIds.includes('encoded_project_categories'), true)
  assert.equal(fixed.summary.appliedFixerIds.includes('encoded_project_categories'), true)

  const transformed = transformLegacyCore(fixed.sourceBundle)
  assert.deepEqual(transformed.projectRows[0].required_job_categories, ['設備工事'])
  assert.deepEqual(transformed.projectRows[0].required_qualifications, ['高所作業車'])
  assert.deepEqual(detectTransformedCoreIssues(transformed), [])
})

test('runCoreMigrationKnownFixers removes encoded project compensation fields', () => {
  const source = {
    companies: [
      {
        id: 'company-4',
        properties: {
          name: '報酬会社',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [
      {
        id: 'collab-4',
        properties: {
          companyId: 'company-4',
          title: '報酬条件の汚染確認',
          content: 'encoded compensation should be repaired',
          paymentSchedule: ENCODED,
          companyInfo: ENCODED,
          status: 'publish',
          createdAt: 1710000000000000,
        },
      },
    ],
    projects: [],
    jobs: [],
  }

  const fixed = runCoreMigrationKnownFixers(source, { autoFixKnown: true })
  assert.equal(fixed.remainingIssues.length, 0)
  assert.equal(fixed.summary.detectedIssueIds.includes('encoded_project_compensation'), true)
  assert.equal(fixed.summary.appliedFixerIds.includes('encoded_project_compensation'), true)

  const transformed = transformLegacyCore(fixed.sourceBundle)
  assert.equal(transformed.projectRows[0].compensation, '要相談')
  assert.deepEqual(detectTransformedCoreIssues(transformed), [])
})
