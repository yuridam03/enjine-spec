import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ApplicationCard } from './ApplicationCard'

vi.mock('next/image', () => ({
  default: ({ alt }: { alt?: string }) => <span>{alt}</span>,
}))

describe('ApplicationCard', () => {
  const baseApplication = {
    id: 'app_1',
    projectId: 'prj_1',
    status: 'approved',
    createdAt: '2026-03-18T00:00:00.000Z',
    updatedAt: '2026-03-18T00:00:00.000Z',
    applicantCompany: {
      id: 'comp_2',
      name: '協力会社A',
      address: '神奈川県横浜市',
      specialties: null,
      strengths: null,
      receivingInterest: 'urgent',
      logoUrl: null,
      averageRating: 0,
      identityVerificationStatus: 'none',
      antiSocialCheckStatus: 'none',
      referralBadge: null,
    },
    assignedUsers: [],
  }

  it('shows purchase-order link when application is approved', () => {
    render(
      <ApplicationCard
        application={baseApplication}
        onApprove={vi.fn()}
        onReject={vi.fn()}
        isLoading={false}
      />
    )

    const link = screen.getByRole('link', { name: '発注書を作成する' })
    expect(link.getAttribute('href')).toBe('/purchase-orders/new?applicationId=app_1')
  })

  it('keeps assigned-user pills shrinkable for long labels', () => {
    render(
      <ApplicationCard
        application={{
          ...baseApplication,
          status: 'pending',
          assignedUsers: [
            {
              id: 'usr_1',
              displayName: 'とても長い担当者名とても長い担当者名とても長い担当者名',
              jobCategory: '非常に長い職種名非常に長い職種名',
              qualifications: [],
              avatarUrl: null,
            },
          ],
        }}
        onApprove={vi.fn()}
        onReject={vi.fn()}
        isLoading={false}
      />
    )

    const chip = screen.getByText(/とても長い担当者名/).closest('div')
    expect(chip?.className).toContain('max-w-full')
    expect(chip?.className).toContain('min-w-0')
    expect(chip?.className).toContain('flex-wrap')
  })
})
