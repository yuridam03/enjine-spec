import { expect } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '../../src/lib/id'
import { test } from '../fixtures'
import type { DatabaseHelper } from '../helpers/db'

function escapeForRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractJobBlock(xml: string, tagName: string, value: string): string {
  const pattern = new RegExp(
    `<job>[\\s\\S]*?<${tagName}>${escapeForRegExp(value)}</${tagName}>[\\s\\S]*?</job>`
  )
  const match = xml.match(pattern)

  if (!match) {
    throw new Error(`Job block not found for ${tagName}=${value}`)
  }

  return match[0]
}

async function createPublishedJobPosting(
  db: DatabaseHelper,
  title: string
): Promise<{
  id: string
  title: string
  referenceNumber: string
  companyName: string
  state: string
  city: string
  salary: string
  description: string
}> {
  const admin = createAdminClient()
  const company = await db.createTestCompany({
    name: `E2E XML 企業 ${Date.now()}`,
    address: '東京都港区1-2-3',
    status: 'active'
  })
  const referenceNumber = `E2E-FEED-${Date.now()}-${Math.floor(Math.random() * 10_000)}`
  const description = 'E2E XML フィード検証用の求人です'
  const state = '東京都'
  const city = '港区芝公園1-1-1'
  const salary = '月給 380,000円〜480,000円'

  const { data, error } = await admin
    .from('job_postings')
    .insert({
      id: generatePrefixedId(ID_PREFIXES.jobPosting),
      company_id: company.id,
      reference_number: referenceNumber,
      title,
      description,
      state,
      city,
      station: '浜松町駅',
      salary,
      job_type: 'full_time',
      benefits: '社会保険完備、交通費支給',
      insurance: '雇用保険、労災保険、健康保険、厚生年金',
      prevent_smoke: '屋内原則禁煙（喫煙室あり）',
      working_hours: '8:00〜17:00（休憩1時間）',
      holiday: '日曜日、祝日',
      contract_period: '期間の定めなし',
      requirements: '施工管理経験',
      business_contents: '総合建設業',
      job_information: '現場は都内中心です',
      status: 'published',
      published_at: new Date().toISOString()
    })
    .select('id')
    .single()

  if (error || !data) {
    throw new Error(`Failed to create published job posting: ${error?.message ?? 'unknown'}`)
  }

  return {
    id: data.id,
    title,
    referenceNumber,
    companyName: company.name,
    state,
    city,
    salary,
    description
  }
}

test.describe('job posting XML feeds', () => {
  test('kyujinbox feed includes a published job posting', async ({ request, db }) => {
    const jobPosting = await createPublishedJobPosting(db, `E2E 求人ボックス ${Date.now()}`)

    const response = await request.get('/feed/kyujinbox.xml')
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('application/xml')

    const xml = await response.text()
    const jobXml = extractJobBlock(xml, 'referenceNumber', jobPosting.referenceNumber)

    expect(jobXml).toContain(`<title>${jobPosting.title}</title>`)
    expect(jobXml).toContain(`<company>${jobPosting.companyName}</company>`)
    expect(jobXml).toContain(`<state>${jobPosting.state}</state>`)
    expect(jobXml).toContain(`<city>${jobPosting.city}</city>`)
    expect(jobXml).toContain(`<salary>${jobPosting.salary}</salary>`)
    expect(jobXml).toContain(`<url>https://enjine.app/job-postings/${jobPosting.id}</url>`)
    expect(jobXml).toContain(`<description>${jobPosting.description}</description>`)
  })

  test('stanby feed includes a published job posting', async ({ request, db }) => {
    const jobPosting = await createPublishedJobPosting(db, `E2E スタンバイ ${Date.now()}`)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

    const response = await request.get('/feed/stanby.xml')
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('application/xml')

    const xml = await response.text()
    const jobXml = extractJobBlock(xml, 'referencenumber', jobPosting.referenceNumber)

    expect(jobXml).toContain(`<title>${jobPosting.title}</title>`)
    expect(jobXml).toContain(`<company>${jobPosting.companyName}</company>`)
    expect(jobXml).toContain(`<state>${jobPosting.state}</state>`)
    expect(jobXml).toContain(`<city>${jobPosting.city}</city>`)
    expect(jobXml).toContain(`<salary>${jobPosting.salary}</salary>`)
    expect(jobXml).toContain(`<url>${baseUrl}/jobs/${jobPosting.referenceNumber}</url>`)
    expect(jobXml).toContain(`<description><![CDATA[${jobPosting.description}]]></description>`)
  })
})
