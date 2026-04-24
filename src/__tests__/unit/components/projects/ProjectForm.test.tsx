import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ProjectForm } from '@/components/projects/ProjectForm'

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}))

describe('ProjectForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  it('shows clarified draft-first attachment guidance in create mode', () => {
    render(<ProjectForm mode="create" />)

    expect(
      screen.getByText('添付ファイルは、いったん案件を下書き保存すると追加できます。'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '下書き保存して添付を追加' })).toBeInTheDocument()
  })

  it('shows published resubmission UI in published edit mode', () => {
    const initialData = {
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
      compensation: '日給18,000円',
      requiredQualifications: ['普通免許'],
      requiredExperienceYears: 3,
      attachments: [],
      status: 'published',
      rejectionReason: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    }

    render(<ProjectForm mode="edit" initialData={initialData} />)

    expect(screen.getByText('保存して再審査へ')).toBeInTheDocument()
    expect(screen.queryByText('下書き保存')).not.toBeInTheDocument()
    expect(screen.queryByText('審査に提出')).not.toBeInTheDocument()
    expect(screen.getByText(/公開中の案件添付は、この再審査フローでは変更できません/)).toBeInTheDocument()
  })

  it('redirects published resubmission to detail with success notice', async () => {
    const initialData = {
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
      compensation: '日給18,000円',
      requiredQualifications: ['普通免許'],
      requiredExperienceYears: 3,
      attachments: [],
      status: 'published',
      rejectionReason: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    }

    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({
        project: {
          ...initialData,
          status: 'under_review',
          updatedAt: '2026-04-10T10:00:00Z',
        },
      }),
    })

    render(<ProjectForm mode="edit" initialData={initialData} />)

    fireEvent.click(screen.getByRole('button', { name: '保存して再審査へ' }))

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/projects/prj_TEST001?notice=resubmitted')
    })
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
