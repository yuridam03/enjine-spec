import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import React from 'react'

const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'prj_TEST000000000000000001' }),
  useRouter: () => ({ push: mockPush }),
}))

const baseProject = {
  id: 'prj_TEST000000000000000001',
  companyId: 'cmp_TEST000000000000000001',
  createdByUserId: 'usr_TEST000000000000000001',
  title: 'テスト案件',
  description: '案件の説明文',
  requiredJobCategories: ['大工'],
  requiredHeadcount: 2,
  location: '東京都渋谷区',
  startDate: '2026-04-01',
  endDate: '2026-04-30',
  recruitmentDeadline: null,
  buildingType: null,
  constructionScopeNewOrRenovation: null,
  constructionScopePrivateOrPublic: null,
  paymentSchedule: null,
  listingPaused: false,
  compensation: '日給15,000円〜',
  requiredQualifications: [],
  requiredExperienceYears: null,
  status: 'under_review' as const,
  rejectionReason: null,
  attachments: [],
  createdAt: '2026-04-01T00:00:00Z',
  updatedAt: '2026-04-02T00:00:00Z',
  company: {
    id: 'cmp_TEST000000000000000001',
    name: 'テスト建設',
    address: '東京都渋谷区',
    status: 'active' as const,
    strengths: '施工力',
    specialties: '新築',
  },
}

describe('AdminProjectDetailPage attachments', () => {
  beforeEach(() => {
    mockPush.mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders image and document attachments', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        project: {
          ...baseProject,
          attachments: [
            {
              kind: 'image',
              path: 'prj/attachments/photo',
              fileName: 'photo.jpg',
              contentType: 'image/jpeg',
              size: 1234,
              publicUrl: 'https://example.com/photo.jpg',
            },
            {
              kind: 'document',
              path: 'prj/attachments/spec',
              fileName: 'spec.pdf',
              contentType: 'application/pdf',
              size: 4567,
              publicUrl: 'https://example.com/spec.pdf',
            },
          ],
        },
      }),
    } as Response)

    const { default: AdminProjectDetailPage } = await import('@/app/admin/projects/[id]/page')
    render(<AdminProjectDetailPage />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '添付ファイル' })).toBeInTheDocument()
    })

    expect(screen.getByRole('img', { name: 'photo.jpg' })).toHaveAttribute('src', 'https://example.com/photo.jpg')
    expect(screen.getByRole('link', { name: 'spec.pdf' })).toHaveAttribute('href', 'https://example.com/spec.pdf')
  })

  it('does not render attachment section when attachments are empty', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ project: baseProject }),
    } as Response)

    const { default: AdminProjectDetailPage } = await import('@/app/admin/projects/[id]/page')
    render(<AdminProjectDetailPage />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'テスト案件' })).toBeInTheDocument()
    })

    expect(screen.queryByRole('heading', { name: '添付ファイル' })).not.toBeInTheDocument()
  })
})
