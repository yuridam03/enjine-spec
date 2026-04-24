'use client'

import type { AnchorHTMLAttributes } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { JobPostingDetail } from './JobPostingDetail'
import type { JobPostingResponse } from '@/lib/job-postings/helpers'

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
  }),
}))

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('./JobPostingStatusBadge', () => ({
  JobPostingStatusBadge: ({ status }: { status: string }) => <span>{status}</span>,
}))

vi.mock('./JobPostingForm', () => ({
  JobPostingForm: () => <div>job-posting-form</div>,
}))

vi.mock('./JobPostingImageUpload', () => ({
  JobPostingImageUpload: () => <div>job-posting-image-upload</div>,
}))

vi.mock('@/components/ui/FallbackImage', () => ({
  FallbackImage: ({ alt }: { alt: string }) => <img alt={alt} />,
}))

const baseJobPosting: JobPostingResponse = {
  id: 'jpst_1',
  companyId: 'cmp_1',
  referenceNumber: 'JP-001',
  title: '施工管理スタッフ',
  description: '仕事内容',
  state: '東京都',
  city: '港区',
  station: null,
  salary: '月給30万円',
  salaryType: 'monthly',
  salaryMinAmount: 300000,
  salaryMaxAmount: null,
  jobType: 'full_time',
  benefits: '社保完備',
  insurance: '雇用保険',
  preventSmoke: '屋内禁煙',
  workingHours: '9:00-18:00',
  holiday: '土日',
  contractPeriod: '期間の定めなし',
  requirements: null,
  headcount: null,
  education: null,
  trialPeriod: null,
  businessContents: null,
  jobInformation: null,
  imageUrls: [],
  status: 'draft',
  rejectionReason: null,
  publishedAt: null,
  expiresAt: null,
  createdAt: '2026-04-08T00:00:00Z',
  updatedAt: '2026-04-08T00:00:00Z',
  companyBusinessCategoryLargeCodes: [],
  companyBusinessCategorySmallCodes: [],
}

describe('JobPostingDetail business category fallback', () => {
  it('shows 未登録 when company business categories are empty', () => {
    render(<JobPostingDetail jobPosting={baseJobPosting} />)

    expect(screen.getByText('対応業種')).toBeInTheDocument()
    expect(screen.getByText('未登録')).toBeInTheDocument()
  })

  it('shows grouped labels instead of 未登録 when categories exist', () => {
    render(
      <JobPostingDetail
        jobPosting={{
          ...baseJobPosting,
          companyBusinessCategoryLargeCodes: ['large_02'],
          companyBusinessCategorySmallCodes: ['small_02_01'],
        }}
      />,
    )

    expect(screen.getByText('建築一式工事')).toBeInTheDocument()
    expect(screen.queryByText('未登録')).not.toBeInTheDocument()
  })
})
