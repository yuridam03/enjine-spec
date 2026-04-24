import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { decodeLegacyEntityHex, normalizeLegacyJobPayload, transformLegacyJobs } from './job_posting_mapping.mjs'
import { stableId } from './core_migration_mapping.mjs'

const jobsFixture = JSON.parse(
  fs.readFileSync('/Users/uenoyama/claude_projects/enjine_app/tmp/legacy-export-43-6-check/jobs.json', 'utf8'),
)

test('decodeLegacyEntityHex parses legacy job embedded address and salary payloads', () => {
  const sample = jobsFixture.find((row) => Object.keys(row.properties ?? {}).length > 0)
  const decodedLocation = decodeLegacyEntityHex(sample.properties.jobLocation)
  const decodedSalary = decodeLegacyEntityHex(sample.properties.baseSalary)
  const decodedWorkingType = decodeLegacyEntityHex(sample.properties.workingType)

  assert.equal(decodedLocation.address.addressRegion, '埼玉県')
  assert.equal(decodedLocation.address.addressLocality, '川口市')
  assert.equal(decodedLocation.address.streetAddress, '芝1丁目42番8号')
  assert.equal(decodedSalary.currency, 'JPY')
  assert.equal(decodedSalary.value.value, 12000)
  assert.equal(decodedSalary.value.unitText, 'DAY')
  assert.equal(decodedWorkingType.type, 'fixed')
  assert.equal(decodedWorkingType.startTime, 510)
  assert.equal(decodedWorkingType.endTime, 1020)
  assert.equal(decodedWorkingType.breakTime, 120)
})

test('transformLegacyJobs maps decoded legacy job into current job_postings row', () => {
  const sample = jobsFixture.find((row) => Object.keys(row.properties ?? {}).length > 0)
  const companyId = stableId('cmp', `legacy-company:${sample.properties.companyId}`)

  const transformed = transformLegacyJobs({
    jobs: [
      {
        legacyEntityId: 'legacy-entity-1',
        rootId: sample.id,
        payload: normalizeLegacyJobPayload(sample.properties),
      },
    ],
    companyIds: new Set([companyId]),
  })

  assert.equal(transformed.jobPostingRows.length, 1)
  assert.equal(transformed.summary.importedJobs, 1)
  assert.equal(transformed.summary.importedPublishedJobs, 1)
  assert.equal(transformed.jobPostingRows[0].company_id, companyId)
  assert.equal(transformed.jobPostingRows[0].status, 'published')
  assert.equal(transformed.jobPostingRows[0].job_type, 'full_time')
  assert.equal(transformed.jobPostingRows[0].salary, '日給12,000円')
  assert.equal(transformed.jobPostingRows[0].state, '埼玉県')
  assert.equal(transformed.jobPostingRows[0].city, '川口市')
  assert.equal(transformed.jobPostingRows[0].working_hours, '08:30〜17:00（休憩120分）')
  assert.equal(transformed.jobPostingRows[0].image_urls[0], sample.properties.thumbnailUrl)
  assert.equal(transformed.legacyJobLinks[0].legacyEntityId, 'legacy-entity-1')
})
