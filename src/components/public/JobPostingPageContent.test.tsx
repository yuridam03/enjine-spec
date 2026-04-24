'use client'

import type { AnchorHTMLAttributes } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { JobPostingPageContent } from './JobPostingPageContent'
import type { PublicJobPostingDetailData } from '@/lib/public/job-posting'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/components/ui/FallbackImage', () => ({
  FallbackImage: ({ alt }: { alt: string }) => <img alt={alt} />,
}))

const baseJobPosting: PublicJobPostingDetailData = {
  id: 'jpst_1',
  reference_number: 'JP-1',
  title: '求人情報',
  description: '仕事内容',
  state: '東京都',
  city: '港区',
  station: null,
  salary: '月給30万円',
  job_type: 'full_time',
  benefits: '社保完備',
  insurance: '雇用保険',
  prevent_smoke: '屋内禁煙',
  working_hours: '9:00-18:00',
  holiday: '土日',
  contract_period: '期間の定めなし',
  requirements: null,
  headcount: null,
  education: null,
  trial_period: null,
  business_contents: null,
  job_information: null,
  image_urls: [],
  published_at: null,
  updated_at: '2026-04-08T00:00:00Z',
  company: {
    id: 'cmp_1',
    name: 'テスト建設',
    address: '東京都港区',
    strengths: '木造建築に強み',
    specialties: 'リフォーム',
    business_category_large_codes: [],
    business_category_small_codes: [],
    logo_url: null,
    average_rating: 0,
    identity_verification_status: 'unverified',
    anti_social_check_status: 'pending',
    anti_social_check_expires_at: null,
    referral_badge: null,
  },
}

describe('JobPostingPageContent business category fallback', () => {
  it('shows 未登録 when company business categories are empty', () => {
    render(<JobPostingPageContent jobPosting={baseJobPosting} showAuthCta={true} />)

    expect(screen.getByText('対応業種')).toBeInTheDocument()
    expect(screen.getByText('未登録')).toBeInTheDocument()
  })

  it('shows grouped labels instead of 未登録 when categories exist', () => {
    render(
      <JobPostingPageContent
        jobPosting={{
          ...baseJobPosting,
          company: {
            ...baseJobPosting.company,
            business_category_large_codes: ['large_02'],
            business_category_small_codes: ['small_02_01'],
          },
        }}
        showAuthCta={true}
      />,
    )

    expect(screen.getByText('建築一式工事')).toBeInTheDocument()
    expect(screen.queryByText('未登録')).not.toBeInTheDocument()
  })

  it('shows auth CTA for signed-out viewers', () => {
    render(<JobPostingPageContent jobPosting={baseJobPosting} showAuthCta={true} />)

    expect(screen.getByText('無料で会員登録')).toBeInTheDocument()
    expect(screen.getByText('ログイン')).toBeInTheDocument()
  })

  it('hides auth CTA for signed-in viewers', () => {
    render(<JobPostingPageContent jobPosting={baseJobPosting} showAuthCta={false} />)

    expect(screen.queryByText('無料で会員登録')).not.toBeInTheDocument()
    expect(screen.queryByText('ログイン')).not.toBeInTheDocument()
    expect(
      screen.queryByText('企業の詳細情報や今後の導線を利用するには会員登録が必要です'),
    ).not.toBeInTheDocument()
  })
})
