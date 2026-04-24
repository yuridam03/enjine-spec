import test from 'node:test'
import assert from 'node:assert/strict'
import {
  looksLikeEncodedLegacyGarbage,
  sanitizeLegacyCategoryLabel,
  sanitizeLegacyFreeText,
  transformLegacyCore,
} from './core_migration_mapping.mjs'

test('transformLegacyCore prefers collaborators over duplicate legacy projects', () => {
  const transformed = transformLegacyCore({
    companies: [
      {
        id: 'company-1',
        properties: {
          name: 'テスト建設',
          address: '千代田1-1-1',
          prefectures: '東京',
          postalCode: '１０００００１',
          phoneNumber: '０３ー１２３４ー５６７８',
          email: ' TEST@EXAMPLE.COM ',
          representativeLastName: '田中',
          representativeFirstName: '太郎',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [
      {
        id: 'collab-1',
        properties: {
          companyId: 'company-1',
          title: '足場工事募集',
          content: '協力会社を募集します',
          prefecture: '東京都',
          address: '千代田1-1-1',
          constructionType: ['足場'],
          paymentSchedule: '日給20,000円',
          status: 'publish',
          createdAt: 1710000000000000,
        },
      },
    ],
    projects: [
      {
        id: 'project-1',
        properties: {
          companyId: 'company-1',
          title: '足場工事募集',
          content: '協力会社を募集します',
          prefecture: '東京都',
          address: '千代田1-1-1',
          status: 'publish',
          createdAt: 1710000000000000,
        },
      },
    ],
    jobs: [],
  })

  assert.equal(transformed.companyRows.length, 1)
  assert.equal(transformed.userRows.length, 1)
  assert.equal(transformed.projectRows.length, 1)
  assert.equal(transformed.companyRows[0].postal_code, '100-0001')
  assert.equal(transformed.companyRows[0].prefecture, '東京都')
  assert.equal(transformed.companyRows[0].street_address, '千代田1-1-1')
  assert.equal(transformed.companyRows[0].contact_phone, '03-1234-5678')
  assert.equal(transformed.companyRows[0].contact_email, 'test@example.com')
  assert.equal(transformed.companyRows[0].contact_person, '田中 太郎')
  assert.equal(transformed.summary.duplicateProjectSignatures, 1)
  assert.equal(transformed.summary.projectSourceCounts.collaborators, 1)
  assert.equal(transformed.summary.projectSourceCounts.projects, 1)
  assert.equal(transformed.projectRows[0].status, 'published')
  assert.deepEqual(transformed.projectRows[0].required_job_categories, ['足場'])
})

test('transformLegacyCore derives structured city and building fields during import', () => {
  const transformed = transformLegacyCore({
    companies: [
      {
        id: 'company-structured-address-1',
        properties: {
          name: '住所分解テスト',
          prefectures: '東京都',
          address: '東京都渋谷区千駄ヶ谷3-1-1 パークマンション301',
          postalCode: '1510051',
          representativeLastName: '佐藤',
          representativeFirstName: '花子',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  })

  const company = transformed.companyRows[0]
  assert.equal(company.postal_code, '151-0051')
  assert.equal(company.prefecture, '東京都')
  assert.equal(company.city, '渋谷区')
  assert.equal(company.street_address, '千駄ヶ谷3-1-1')
  assert.equal(company.building, 'パークマンション301')
})

test('transformLegacyCore keeps city-only addresses in street_address fallback for deterministic coverage', () => {
  const transformed = transformLegacyCore({
    companies: [
      {
        id: 'company-city-only-1',
        properties: {
          name: '市区町村のみテスト',
          prefectures: '埼玉県',
          address: '越谷市',
          representativeLastName: '吉澤',
          representativeFirstName: '健仁',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  })

  const company = transformed.companyRows[0]
  assert.equal(company.prefecture, '埼玉県')
  assert.equal(company.city, '越谷市')
  assert.equal(company.street_address, '越谷市')
  assert.equal(company.building, null)
})

test('transformLegacyCore maps unknown project status to draft', () => {
  const transformed = transformLegacyCore({
    companies: [
      {
        id: 'company-2',
        properties: {
          name: '別会社',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [
      {
        id: 'project-2',
        properties: {
          companyId: 'company-2',
          title: '内装工事',
          content: 'テスト案件',
          status: 'mystery_status',
          createdAt: 1710000000000000,
        },
      },
    ],
    jobs: [{ id: 'job-1', properties: {} }],
  })

  assert.equal(transformed.projectRows.length, 1)
  assert.equal(transformed.projectRows[0].status, 'draft')
  assert.equal(
    transformed.summary.deferredKinds.jobs,
    'legacy jobs -> job_postings is deferred from 43-6',
  )
})

test('sanitizeLegacyCategoryLabel drops encoded legacy garbage from specialties', () => {
  assert.equal(
    looksLikeEncodedLegacyGarbage(
      '6a046a0072007a281a0e636976696c416e645075626c696320002a141a12e6b091e99693e585ace585b1e4b8a1e696b97a361a1c6e6577436f6e737472756374696f6e416e6452656d6f64656c696e6720002a141a12e696b0e7af89e694b9e4bfaee4b8a1e696b9820100',
    ),
    true,
  )
  assert.equal(
    sanitizeLegacyCategoryLabel(
      '6a046a0072007a281a0e636976696c416e645075626c696320002a141a12e6b091e99693e585ace585b1e4b8a1e696b97a361a1c6e6577436f6e737472756374696f6e416e6452656d6f64656c696e6720002a141a12e696b0e7af89e694b9e4bfaee4b8a1e696b9820100',
    ),
    null,
  )
  assert.equal(sanitizeLegacyCategoryLabel('清掃工事_ハウスクリーニング'), '清掃工事_ハウスクリーニング')
})

test('transformLegacyCore drops encoded garbage from project categories and qualifications', () => {
  const encoded =
    '6a046a0072007a281a0e636976696c416e645075626c696320002a141a12e6b091e99693e585ace585b1e4b8a1e696b97a361a1c6e6577436f6e737472756374696f6e416e6452656d6f64656c696e6720002a141a12e696b0e7af89e694b9e4bfaee4b8a1e696b9820100'

  const transformed = transformLegacyCore({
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
          content: 'カテゴリの汚染確認',
          constructionType: ['設備工事'],
          constructionWorkDistinction: encoded,
          requiredQualifications: ['高所作業車'],
          qualifications: encoded,
          status: 'publish',
          createdAt: 1710000000000000,
        },
      },
    ],
    projects: [],
    jobs: [],
  })

  assert.equal(transformed.projectRows.length, 1)
  assert.deepEqual(transformed.projectRows[0].required_job_categories, ['設備工事'])
  assert.deepEqual(transformed.projectRows[0].required_qualifications, ['高所作業車'])
})

test('sanitizeLegacyFreeText drops encoded legacy garbage from project compensation fields', () => {
  const encoded =
    '6a046a0072007a181a1069734964656e74696669636174696f6e20002a021000'

  assert.equal(sanitizeLegacyFreeText(encoded), '')
  assert.equal(sanitizeLegacyFreeText('日給20,000円'), '日給20,000円')
})

test('transformLegacyCore falls back to 要相談 when compensation sources are encoded garbage', () => {
  const encoded =
    '6a046a0072007a181a1069734964656e74696669636174696f6e20002a021000'

  const transformed = transformLegacyCore({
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
          content: 'encoded compensation should be ignored',
          paymentSchedule: encoded,
          companyInfo: encoded,
          status: 'publish',
          createdAt: 1710000000000000,
        },
      },
    ],
    projects: [],
    jobs: [],
  })

  assert.equal(transformed.projectRows.length, 1)
  assert.equal(transformed.projectRows[0].compensation, '要相談')
})

test('transformLegacyCore keeps malformed legacy source values out of structured company fields', () => {
  const transformed = transformLegacyCore({
    companies: [
      {
        id: 'company-5',
        properties: {
          name: 'structured cleanup company',
          prefectures: 'Kyoto',
          address: 'yawatasiyawataKaitoyama-31-14 Yawata',
          postalCode: '6148011',
          phoneNumber: '090',
          email: 'foo@gmail',
          representativeLastName: '岡﨑',
          representativeFirstName: '大助',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  })

  const company = transformed.companyRows[0]
  assert.equal(company.postal_code, '614-8011')
  assert.equal(company.prefecture, null)
  assert.equal(company.contact_phone, null)
  assert.equal(company.contact_email, null)
  assert.match(company.address, /Kyoto/)
  assert.match(company.contact_info, /foo@gmail/)
  assert.match(company.contact_info, /090/)
  assert.equal(transformed.summary.coverageGuards.malformedStructuredValuesSuppressed.prefecture, 1)
  assert.equal(transformed.summary.coverageGuards.malformedStructuredValuesSuppressed.contact_phone, 1)
  assert.equal(transformed.summary.coverageGuards.malformedStructuredValuesSuppressed.contact_email, 1)
})

test('transformLegacyCore suppresses generated fallback contact person from structured fields', () => {
  const transformed = transformLegacyCore({
    companies: [
      {
        id: 'company-6',
        properties: {
          name: 'source blank company',
          createdAt: 1710000000000000,
        },
      },
    ],
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  })

  const company = transformed.companyRows[0]
  assert.equal(company.contact_person, null)
  assert.equal(company.street_address, null)
  assert.equal(company.contact_info, '連絡先未設定')
  assert.equal(transformed.summary.coverageGuards.generatedContactPersonSuppressed, 1)
  assert.equal(transformed.summary.coverageGuards.companiesCreatedWithSourceBlankStructured, 1)
})
