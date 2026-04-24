import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const mockPush = vi.fn()
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'bapp_001' }),
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import AdminBadgeApplicationDetailPage from './page'

const mockApplication = {
  id: 'bapp_001',
  companyId: 'comp_001',
  badgeType: 'corporate',
  status: 'submitted',
  applicantUserId: 'usr_001',
  formData: { corp_number: '1234567890123' },
  documentUrls: ['path/doc.pdf'],
  reviewerAdminId: null,
  reviewedAt: null,
  rejectionReason: null,
  adminNotes: null,
  createdAt: '2026-03-17T00:00:00Z',
  updatedAt: '2026-03-17T00:00:00Z',
  companyName: 'テスト建設株式会社',
  applicantName: '山田太郎',
}

describe('AdminBadgeApplicationDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function setupMocks(application = mockApplication, documents: unknown[] = []) {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ ...application }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ documents }),
      })
  }

  it('renders application details', async () => {
    setupMocks()
    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByText('テスト建設株式会社')).toBeTruthy()
      expect(screen.getByText('山田太郎')).toBeTruthy()
      expect(screen.getByText('法人確認済')).toBeTruthy()
    })
  })

  it('renders form data key-value pairs', async () => {
    setupMocks()
    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByText('corp_number')).toBeTruthy()
      expect(screen.getByText('1234567890123')).toBeTruthy()
    })
  })

  it('renders approve and reject buttons for submitted status', async () => {
    setupMocks()
    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /承認する/ })).toBeTruthy()
      expect(screen.getByRole('button', { name: /差し戻す/ })).toBeTruthy()
    })
  })

  it('does not render action buttons for approved status', async () => {
    setupMocks({ ...mockApplication, status: 'approved' })
    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByText('テスト建設株式会社')).toBeTruthy()
    })
    expect(screen.queryByRole('button', { name: /承認する/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /差し戻す/ })).toBeNull()
  })

  it('opens reject modal when reject button clicked', async () => {
    setupMocks()
    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /差し戻す/ })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: /差し戻す/ }))
    await waitFor(() => {
      expect(screen.getByPlaceholderText('差し戻し理由を入力...')).toBeTruthy()
    })
  })

  it('calls approve API and navigates back', async () => {
    setupMocks()
    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ success: true }) })

    // Mock window.confirm
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /承認する/ })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: /承認する/ }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(3) // detail + docs + approve
      const [url, options] = mockFetch.mock.calls[2]
      expect(url).toBe('/api/admin/badge-applications/bapp_001/approve')
      expect(options.method).toBe('POST')
    })
  })

  it('submits rejection with reason', async () => {
    setupMocks()
    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ success: true }) })

    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /差し戻す/ })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: /差し戻す/ }))

    await waitFor(() => {
      expect(screen.getByPlaceholderText('差し戻し理由を入力...')).toBeTruthy()
    })

    const textarea = screen.getByPlaceholderText('差し戻し理由を入力...')
    fireEvent.change(textarea, { target: { value: '書類不備です' } })

    fireEvent.click(screen.getByRole('button', { name: /差し戻しを実行/ }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(3) // detail + docs + reject
      const [url, options] = mockFetch.mock.calls[2]
      expect(url).toBe('/api/admin/badge-applications/bapp_001/reject')
      expect(options.method).toBe('POST')
      const body = JSON.parse(options.body)
      expect(body.rejectionReason).toBe('書類不備です')
    })
  })

  it('renders documents section', async () => {
    setupMocks(mockApplication, [
      { path: 'path/doc.pdf', signedUrl: 'https://example.com/signed', filename: 'doc.pdf' },
    ])
    render(<AdminBadgeApplicationDetailPage />)
    await waitFor(() => {
      expect(screen.getByText('doc.pdf')).toBeTruthy()
    })
  })

  it('renders loading state', () => {
    mockFetch.mockReturnValueOnce(new Promise(() => {}))
    render(<AdminBadgeApplicationDetailPage />)
    expect(screen.getByText('読み込み中...')).toBeTruthy()
  })
})
