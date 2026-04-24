import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { JobPostingList } from '@/components/job-postings/JobPostingList'
import type { JobPostingResponse } from '@/lib/job-postings/helpers'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

function makeJobPosting(overrides: Partial<JobPostingResponse> = {}): JobPostingResponse {
  return {
    id: 'jpst_TEST000000000000000001',
    companyId: 'cmp_TEST000000000000000001',
    referenceNumber: 'JP-20260314-0001',
    title: 'テスト求人',
    description: 'テスト説明',
    state: '東京都',
    city: '新宿区',
    station: null,
    salary: '月給 300,000円',
    jobType: 'full_time',
    benefits: '社会保険完備',
    insurance: '雇用保険',
    preventSmoke: '屋内禁煙',
    workingHours: '9:00-18:00',
    holiday: '土日祝',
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
    createdAt: '2026-03-14T00:00:00Z',
    updatedAt: '2026-03-14T00:00:00Z',
    ...overrides,
  }
}

describe('JobPostingList', () => {
  it('renders empty state', () => {
    render(<JobPostingList jobPostings={[]} companyStatus="active" />)
    expect(screen.getByText('求人はまだありません')).toBeInTheDocument()
  })

  it('renders header with title and new button', () => {
    render(<JobPostingList jobPostings={[]} companyStatus="active" />)
    expect(screen.getByText('自社求人管理')).toBeInTheDocument()
    expect(screen.getByText('新規作成')).toBeInTheDocument()
  })

  it('disables new button for provisional company', () => {
    render(<JobPostingList jobPostings={[]} companyStatus="provisional" />)
    expect(screen.getByText('本登録後に求人を作成できます')).toBeInTheDocument()
    expect(screen.queryByText('新規作成')).not.toBeInTheDocument()
  })

  it('renders job posting cards', () => {
    const postings = [
      makeJobPosting({ title: '大工募集' }),
      makeJobPosting({ id: 'jpst_TEST2', title: '電気工事士募集', status: 'published' }),
    ]
    render(<JobPostingList jobPostings={postings} companyStatus="active" />)
    expect(screen.getByText('大工募集')).toBeInTheDocument()
    expect(screen.getByText('電気工事士募集')).toBeInTheDocument()
  })

  it('filters by status tab', () => {
    const postings = [
      makeJobPosting({ title: '下書き求人', status: 'draft' }),
      makeJobPosting({ id: 'jpst_TEST2', title: '公開求人', status: 'published' }),
    ]
    render(<JobPostingList jobPostings={postings} companyStatus="active" />)

    // Click published tab (button, not badge)
    const publishedTab = screen.getAllByText('公開中').find(
      (el) => el.closest('button') !== null
    )
    fireEvent.click(publishedTab!)

    expect(screen.queryByText('下書き求人')).not.toBeInTheDocument()
    expect(screen.getByText('公開求人')).toBeInTheDocument()
  })

  it('shows status tabs with counts', () => {
    const postings = [
      makeJobPosting({ status: 'draft' }),
      makeJobPosting({ id: 'jpst_TEST2', status: 'draft' }),
      makeJobPosting({ id: 'jpst_TEST3', status: 'published' }),
    ]
    render(<JobPostingList jobPostings={postings} companyStatus="active" />)

    // "すべて" tab should show 3
    expect(screen.getByText('3')).toBeInTheDocument()
  })
})
