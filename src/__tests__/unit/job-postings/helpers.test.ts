import { describe, it, expect } from 'vitest'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import type { JobPostingRow } from '@/lib/job-postings/helpers'

const baseRow: JobPostingRow = {
  id: 'jpst_TEST000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  reference_number: 'JP-20260314-00001',
  title: 'フロントエンドエンジニア',
  description: 'Reactを使ったWebアプリ開発',
  state: '東京都',
  city: '渋谷区',
  station: '渋谷駅',
  salary: '月給300,000円〜500,000円',
  job_type: 'full_time',
  benefits: '交通費支給、社保完備',
  insurance: '健康保険、厚生年金、雇用保険、労災保険',
  prevent_smoke: '屋内全面禁煙',
  working_hours: '9:00〜18:00',
  holiday: '土日祝',
  contract_period: '期間の定めなし',
  requirements: '実務経験3年以上',
  headcount: 2,
  education: '大卒以上',
  trial_period: '3ヶ月',
  business_contents: 'Web開発事業',
  job_information: '働きやすい環境です',
  image_urls: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
  status: 'draft',
  rejection_reason: null,
  published_at: null,
  expires_at: null,
  created_at: '2026-03-14T00:00:00Z',
  updated_at: '2026-03-14T00:00:00Z',
}

describe('jobPostingRowToResponse', () => {
  it('converts snake_case row to camelCase response', () => {
    const result = jobPostingRowToResponse(baseRow)
    expect(result).toEqual({
      id: 'jpst_TEST000000000000000001',
      companyId: 'cmp_SEED000000000000000001',
      referenceNumber: 'JP-20260314-00001',
      title: 'フロントエンドエンジニア',
      description: 'Reactを使ったWebアプリ開発',
      state: '東京都',
      city: '渋谷区',
      station: '渋谷駅',
      salary: '月給300,000円〜500,000円',
      jobType: 'full_time',
      benefits: '交通費支給、社保完備',
      insurance: '健康保険、厚生年金、雇用保険、労災保険',
      preventSmoke: '屋内全面禁煙',
      workingHours: '9:00〜18:00',
      holiday: '土日祝',
      contractPeriod: '期間の定めなし',
      requirements: '実務経験3年以上',
      headcount: 2,
      education: '大卒以上',
      trialPeriod: '3ヶ月',
      businessContents: 'Web開発事業',
      jobInformation: '働きやすい環境です',
      imageUrls: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
      status: 'draft',
      rejectionReason: null,
      publishedAt: null,
      expiresAt: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    })
  })

  it('converts null image_urls to empty array', () => {
    const row = { ...baseRow, image_urls: null }
    const result = jobPostingRowToResponse(row)
    expect(result.imageUrls).toEqual([])
  })

  it('handles null optional fields correctly', () => {
    const row = {
      ...baseRow,
      station: null,
      requirements: null,
      headcount: null,
      education: null,
      trial_period: null,
      business_contents: null,
      job_information: null,
      rejection_reason: null,
      published_at: null,
      expires_at: null,
    }
    const result = jobPostingRowToResponse(row)
    expect(result.station).toBeNull()
    expect(result.requirements).toBeNull()
    expect(result.headcount).toBeNull()
    expect(result.education).toBeNull()
    expect(result.trialPeriod).toBeNull()
    expect(result.businessContents).toBeNull()
    expect(result.jobInformation).toBeNull()
    expect(result.rejectionReason).toBeNull()
    expect(result.publishedAt).toBeNull()
    expect(result.expiresAt).toBeNull()
  })

  it('preserves published_at and expires_at when set', () => {
    const row = {
      ...baseRow,
      status: 'published',
      published_at: '2026-03-15T10:00:00Z',
      expires_at: '2026-06-15T10:00:00Z',
    }
    const result = jobPostingRowToResponse(row)
    expect(result.publishedAt).toBe('2026-03-15T10:00:00Z')
    expect(result.expiresAt).toBe('2026-06-15T10:00:00Z')
  })
})
