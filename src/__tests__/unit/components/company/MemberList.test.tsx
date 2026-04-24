import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemberList } from '@/components/company/MemberList'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const ADMIN_ID = 'usr_SEED000000000000000001'
const MEMBER_ID = 'usr_SEED000000000000000002'

const members = [
  {
    id: ADMIN_ID,
    displayName: '田中太郎',
    avatarUrl: null,
    role: 'admin' as const,
    jobCategory: '大工',
    createdAt: '2026-03-13T00:00:00Z',
  },
  {
    id: MEMBER_ID,
    displayName: '山田花子',
    avatarUrl: 'https://example.com/avatar.png',
    role: 'member' as const,
    jobCategory: null,
    createdAt: '2026-03-13T01:00:00Z',
  },
]

describe('MemberList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders member count and names', () => {
    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={ADMIN_ID}
        isAdmin={true}
      />
    )

    expect(screen.getByText('メンバー一覧（2名）')).toBeInTheDocument()
    expect(screen.getByText('田中太郎')).toBeInTheDocument()
    expect(screen.getByText('山田花子')).toBeInTheDocument()
  })

  it('shows (自分) label for current user', () => {
    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={ADMIN_ID}
        isAdmin={true}
      />
    )

    expect(screen.getByText('(自分)')).toBeInTheDocument()
  })

  it('shows role change and remove buttons for admin viewing other members', () => {
    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={ADMIN_ID}
        isAdmin={true}
      />
    )

    // There should be one remove button (for the other member, not self)
    expect(screen.getAllByText('除外')).toHaveLength(1)
  })

  it('hides action buttons for member role', () => {
    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={MEMBER_ID}
        isAdmin={false}
      />
    )

    expect(screen.queryByText('除外')).not.toBeInTheDocument()
  })

  it('calls PATCH API on role change', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ userId: MEMBER_ID, role: 'admin' }),
    })

    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={ADMIN_ID}
        isAdmin={true}
      />
    )

    // Find the select for the other member and change it
    const selects = screen.getAllByRole('combobox')
    fireEvent.change(selects[0], { target: { value: 'admin' } })

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        `/api/companies/${TEST_COMPANY_ID}/members/${MEMBER_ID}`,
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ role: 'admin' }),
        })
      )
    })
  })

  it('calls DELETE API on remove with confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    })

    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={ADMIN_ID}
        isAdmin={true}
      />
    )

    fireEvent.click(screen.getByText('除外'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        `/api/companies/${TEST_COMPANY_ID}/members/${MEMBER_ID}`,
        { method: 'DELETE' }
      )
    })
  })

  it('shows error on API failure', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ error: 'At least one admin required' }),
    })

    render(
      <MemberList
        companyId={TEST_COMPANY_ID}
        members={members}
        currentUserId={ADMIN_ID}
        isAdmin={true}
      />
    )

    const selects = screen.getAllByRole('combobox')
    fireEvent.change(selects[0], { target: { value: 'admin' } })

    await waitFor(() => {
      expect(
        screen.getByText('At least one admin required')
      ).toBeInTheDocument()
    })
  })
})
