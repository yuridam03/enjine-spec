'use client'

import type { AnchorHTMLAttributes } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { JobPostingCard } from '@/components/job-postings/JobPostingCard'

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => (
    <a href={href} data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/components/job-postings/JobPostingStatusBadge', () => ({
  JobPostingStatusBadge: ({ status }: { status: string }) => <span>{status}</span>,
}))

describe('JobPostingCard', () => {
  it('renders the saved title as the primary heading', () => {
    render(
      <JobPostingCard
        jobPosting={{
          id: 'jpst_1',
          companyId: 'cmp_1',
          referenceNumber: 'JP-001',
          title: '施工管理スタッフ',
          description: '仕事内容',
          state: '東京都',
          city: '港区',
          station: '新橋駅',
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
          updatedAt: new Date().toISOString(),
        }}
      />,
    )

    expect(screen.getByRole('heading', { level: 3, name: '施工管理スタッフ' })).toBeInTheDocument()
    expect(screen.getByText('月給30万円')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('data-prefetch', 'false')
  })
})
