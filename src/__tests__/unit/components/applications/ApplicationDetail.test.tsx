import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApplicationDetail } from '@/components/applications/ApplicationDetail'
import type { ApplicationDetail as ApplicationDetailType } from '@/lib/applications/helpers'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('next/image', () => ({
  default: ({
    alt,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { alt: string }) => (
    <img alt={alt} {...props} />
  ),
}))

const baseApplication: ApplicationDetailType = {
  id: 'apl_test',
  projectId: 'prj_test',
  status: 'approved',
  createdAt: '2026-03-31T00:00:00Z',
  updatedAt: '2026-03-31T00:00:00Z',
  project: {
    id: 'prj_test',
    title: '内装改修案件',
    description: '現場の補修作業',
    location: '東京都',
    startDate: '2026-04-01',
    endDate: '2026-04-15',
    compensation: '日当25000円',
    status: 'published',
  },
  applicantCompany: {
    id: 'cmp_applicant',
    name: '応募建設',
    address: '大阪府大阪市北区梅田1-2-3',
    contactInfo: '06-1234-5678',
    contactPhone: '06-1234-5678',
    contactEmail: 'apply@example.com',
    contactPerson: '応募担当',
    contactNotes: '午後連絡希望',
    specialties: '内装',
    strengths: '丁寧',
    receivingInterest: 'soon',
    logoUrl: null,
    photoUrls: [],
    averageRating: 3.5,
    identityVerificationStatus: 'verified',
    antiSocialCheckStatus: 'verified',
    referralBadge: null,
  },
  postingCompany: {
    id: 'cmp_posting',
    name: '投稿建設',
    contactInfo: '03-9876-5432',
    contactPhone: '03-9876-5432',
    contactEmail: 'post@example.com',
    contactPerson: '投稿担当',
    contactNotes: '午前連絡希望',
  },
  assignedUsers: [],
  chatRoomId: 'chrm_test',
}

describe('ApplicationDetail', () => {
  it('renders structured disclosed contact fields when present', () => {
    render(<ApplicationDetail application={baseApplication} />)

    expect(screen.getByText('マッチングが成立しました')).toBeInTheDocument()
    expect(screen.getByText('投稿建設')).toBeInTheDocument()
    expect(screen.getAllByText('応募建設')).toHaveLength(2)
    expect(screen.getAllByText('電話番号')).toHaveLength(2)
    expect(screen.getByText('03-9876-5432')).toBeInTheDocument()
    expect(screen.getByText('06-1234-5678')).toBeInTheDocument()
    expect(screen.getByText('post@example.com')).toBeInTheDocument()
    expect(screen.getByText('apply@example.com')).toBeInTheDocument()
    expect(screen.getByText('投稿担当')).toBeInTheDocument()
    expect(screen.getByText('応募担当')).toBeInTheDocument()
  })

  it('falls back to legacy contactInfo when structured fields are absent', () => {
    render(
      <ApplicationDetail
        application={{
          ...baseApplication,
          applicantCompany: {
            ...baseApplication.applicantCompany,
            contactPhone: null,
            contactEmail: null,
            contactPerson: null,
            contactNotes: null,
          },
          postingCompany: {
            ...baseApplication.postingCompany,
            contactPhone: null,
            contactEmail: null,
            contactPerson: null,
            contactNotes: null,
          },
        }}
      />
    )

    expect(screen.getByText('03-9876-5432')).toBeInTheDocument()
    expect(screen.getByText('06-1234-5678')).toBeInTheDocument()
    expect(screen.queryByText('post@example.com')).not.toBeInTheDocument()
    expect(screen.queryByText('apply@example.com')).not.toBeInTheDocument()
    expect(screen.queryByText('電話番号')).not.toBeInTheDocument()
  })
})
