import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { JobPostingDetail } from '@/components/job-postings/JobPostingDetail'

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}))

describe('JobPostingDetail', () => {
  const jobPosting = {
    id: 'jpst_TEST001',
    companyId: 'cmp_TEST001',
    referenceNumber: 'JP-001',
    title: '公開中求人',
    description: '説明文',
    state: '東京都',
    city: '新宿区',
    station: '新宿駅',
    salary: '月給30万',
    salaryType: 'monthly',
    salaryMinAmount: 300000,
    salaryMaxAmount: null,
    jobType: 'full_time',
    benefits: '社保完備',
    insurance: '雇用保険',
    preventSmoke: '屋内禁煙',
    workingHours: '9-18時',
    holiday: '土日祝',
    contractPeriod: '期間なし',
    requirements: '普通免許',
    headcount: 2,
    education: null,
    trialPeriod: null,
    businessContents: null,
    jobInformation: null,
    imageUrls: ['https://example.com/photo.jpg'],
    status: 'under_review' as const,
    rejectionReason: null,
    publishedAt: '2026-04-01T00:00:00Z',
    expiresAt: null,
    createdAt: '2026-03-14T00:00:00Z',
    updatedAt: '2026-03-14T00:00:00Z',
    companyBusinessCategoryLargeCodes: [],
    companyBusinessCategorySmallCodes: [],
  }

  it('shows a success banner when opened after resubmission', () => {
    render(<JobPostingDetail jobPosting={jobPosting} notice="resubmitted" />)

    expect(screen.getByText('再審査へ提出しました。')).toBeInTheDocument()
  })
})
