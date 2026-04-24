/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UserRow } from '@/lib/users/helpers'

const mockRedirect = vi.fn()
const mockGetCurrentUser = vi.fn()
const mockFrom = vi.fn()
type MockAuthProviderRow = { provider: 'line' | 'google' | 'apple' }

let mockDbUser: UserRow = {
  id: 'usr_profile',
  company_id: 'cmp_profile',
  line_user_id: 'U_line_profile',
  email: 'worker@example.com',
  display_name: '山田 太郎',
  avatar_url: 'https://example.com/avatar.png',
  phone_number: '09012345678',
  phone_verified: true,
  role: 'member',
  job_category: '大工',
  qualifications: ['一級建築士'],
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

let mockCompany = { name: '円陣建設' }
let mockAuthProviders: MockAuthProviderRow[] = [
  { provider: 'line' },
  { provider: 'google' },
]
let mockAuthProvidersError: { message: string } | null = null

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    mockRedirect(url)
    throw new Error('NEXT_REDIRECT')
  },
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode
    href: string
    [key: string]: unknown
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/components/profile/ProfileEditForm', () => ({
  ProfileEditForm: () => <div>profile-edit-form</div>,
}))

vi.mock('@/components/construction-records/ConstructionRecordList', () => ({
  ConstructionRecordList: () => <div>construction-record-list</div>,
}))

import ProfilePage from './page'

describe('ProfilePage LINE unlink section', () => {
  beforeEach(() => {
    mockRedirect.mockReset()
    mockGetCurrentUser.mockReset()
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_profile',
      company_id: 'cmp_profile',
      auth_provider: 'google',
      line_user_id: 'U_line_profile',
      role: 'member',
      phone_verified: true,
      phone_verified_at: Date.now(),
      iat: Date.now(),
      exp: Date.now() + 3600,
    })

    mockDbUser = {
      id: 'usr_profile',
      company_id: 'cmp_profile',
      line_user_id: 'U_line_profile',
      email: 'worker@example.com',
      display_name: '山田 太郎',
      avatar_url: 'https://example.com/avatar.png',
      phone_number: '09012345678',
      phone_verified: true,
      role: 'member',
      job_category: '大工',
      qualifications: ['一級建築士'],
      created_at: '2026-03-13T00:00:00Z',
      updated_at: '2026-03-13T00:00:00Z',
    }
    mockCompany = { name: '円陣建設' }
    mockAuthProviders = [{ provider: 'line' }, { provider: 'google' }]
    mockAuthProvidersError = null

    mockFrom.mockReset()
    mockFrom.mockImplementation((table: string) => ({
      select: () => {
        if (table === 'user_auth_providers') {
          return {
            eq: async () => ({
              data: mockAuthProviders,
              error: mockAuthProvidersError,
            }),
          }
        }

        return {
          eq: () => ({
            single: async () =>
              table === 'users'
                ? { data: mockDbUser, error: null }
                : { data: mockCompany, error: null },
          }),
        }
      },
    }))
  })

  it('renders the unlink section, auth methods, and success banner', async () => {
    const component = await ProfilePage({
      searchParams: Promise.resolve({ notice: 'line_unlinked' }),
    })

    render(component)

    expect(
      screen.getByText('LINEログインの認可を解除しました。LINE通知は停止しています。'),
    ).toBeInTheDocument()
    expect(screen.getByText('利用中のログイン方法')).toBeInTheDocument()
    expect(screen.getByText('LINE')).toBeInTheDocument()
    expect(screen.getByText('Google')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'LINEログインの認可を解除する' }),
    ).toHaveAttribute('href', '/api/auth/line/login?intent=unlink')
    expect(
      screen.getByText('解除後もアカウント自体は削除されません。'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('再連携する場合はログイン画面から再度LINEでログインしてください。'),
    ).toBeInTheDocument()
  })

  it('omits the unlink button when no LINE account is linked', async () => {
    mockDbUser = {
      ...mockDbUser,
      line_user_id: null,
    }
    mockAuthProviders = [{ provider: 'apple' }]

    const component = await ProfilePage({
      searchParams: Promise.resolve({ error: 'line_unlink_failed' }),
    })

    render(component)

    expect(
      screen.getByText('LINE連携の解除に失敗しました。時間をおいて再度お試しください。'),
    ).toBeInTheDocument()
    expect(screen.getByText('Apple')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'LINEログインの認可を解除する' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('LINEログインは未連携です。')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'LINEログインを連携する' }),
    ).toHaveAttribute('href', '/api/auth/line/login?intent=link')
  })

  it('renders LINE link success and conflict messages', async () => {
    mockDbUser = {
      ...mockDbUser,
      line_user_id: null,
    }
    mockAuthProviders = [{ provider: 'google' }]

    const successComponent = await ProfilePage({
      searchParams: Promise.resolve({ notice: 'line_linked' }),
    })

    render(successComponent)

    expect(
      screen.getByText('LINEログインを連携しました。'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'LINEログインを連携する' }),
    ).toHaveAttribute('href', '/api/auth/line/login?intent=link')

    const conflictComponent = await ProfilePage({
      searchParams: Promise.resolve({
        error: 'line_already_linked_to_other',
      }),
    })

    render(conflictComponent)

    expect(
      screen.getByText('そのLINEアカウントは他のユーザーに連携済みです。'),
    ).toBeInTheDocument()
  })

  it('logs provider query failures without backfilling chips from users columns', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    mockAuthProviders = []
    mockAuthProvidersError = { message: 'provider query failed' }

    const component = await ProfilePage({
      searchParams: Promise.resolve({}),
    })

    render(component)

    expect(consoleError).toHaveBeenCalledWith(
      'Failed to load profile auth providers:',
      mockAuthProvidersError,
    )
    expect(
      screen.getByText('連携済みのソーシャルログインはありません。'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'LINEログインの認可を解除する' }),
    ).toHaveAttribute('href', '/api/auth/line/login?intent=unlink')

    consoleError.mockRestore()
  })
})
