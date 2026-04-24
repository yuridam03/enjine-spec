import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockHeaders = vi.fn()
const mockRequireAdmin = vi.fn()
const mockCreateAdminClient = vi.fn()

vi.mock('next/headers', () => ({
  headers: () => mockHeaders(),
}))

vi.mock('@/lib/auth/admin-session', () => ({
  requireAdmin: () => mockRequireAdmin(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockCreateAdminClient(),
}))

vi.mock('@/components/admin/AdminShell', () => ({
  default: ({
    adminName,
    adminEmail,
    children,
  }: {
    adminName: string
    adminEmail: string
    children: React.ReactNode
  }) => (
    <div>
      <span>{adminName}</span>
      <span>{adminEmail}</span>
      {children}
    </div>
  ),
}))

describe('AdminLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockHeaders.mockResolvedValue({
      get: vi.fn().mockReturnValue(null),
    })
    mockRequireAdmin.mockResolvedValue({
      admin_id: 'adm_SEED000000000000000001',
      email: 'admin@example.com',
      display_name: '運営 太郎',
      admin_role: 'operator',
      iat: 1,
      exp: 2,
    })
  })

  it('uses the admin display name from session payload without extra DB lookup', async () => {
    const { default: AdminLayout } = await import('@/app/admin/layout')

    const page = await AdminLayout({
      children: <div>dashboard body</div>,
    })

    render(page)

    expect(screen.getByText('運営 太郎')).toBeInTheDocument()
    expect(screen.getByText('admin@example.com')).toBeInTheDocument()
    expect(screen.getByText('dashboard body')).toBeInTheDocument()
    expect(mockCreateAdminClient).not.toHaveBeenCalled()
  })
})
