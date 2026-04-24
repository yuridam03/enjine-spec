import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProjectDetail } from '@/components/projects/ProjectDetail'

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}))

describe('ProjectDetail', () => {
  const detail = {
    id: 'prj_TEST001',
    companyId: 'cmp_TEST001',
    createdByUserId: 'usr_TEST001',
    title: '公開中案件',
    description: '説明文',
    requiredJobCategories: ['大工'],
    requiredHeadcount: 3,
    location: '東京都新宿区',
    startDate: '2026-04-10',
    endDate: '2026-04-20',
    recruitmentDeadline: null as string | null,
    buildingType: null as string | null,
    constructionScopeNewOrRenovation: null as string | null,
    constructionScopePrivateOrPublic: null as string | null,
    paymentSchedule: null as string | null,
    listingPaused: false,
    compensation: '日給18,000円',
    requiredQualifications: ['普通免許'],
    requiredExperienceYears: 3,
    attachments: [],
    status: 'under_review' as const,
    rejectionReason: null,
    createdAt: '2026-03-14T00:00:00Z',
    updatedAt: '2026-03-14T00:00:00Z',
    company: null,
  }

  it('shows a success banner when opened after resubmission', () => {
    render(<ProjectDetail detail={detail} notice="resubmitted" />)

    expect(screen.getByText('再審査へ提出しました。')).toBeInTheDocument()
  })
})
