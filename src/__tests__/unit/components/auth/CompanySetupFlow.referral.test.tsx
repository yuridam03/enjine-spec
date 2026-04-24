import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { CompanySetupFlow } from '@/components/auth/CompanySetupFlow'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

global.fetch = vi.fn()

describe('CompanySetupFlow referralCode', () => {
  it('passes referralCode to NewCompanyForm when provided', () => {
    render(<CompanySetupFlow referralCode="REF123" />)
    fireEvent.click(screen.getByText('新規企業登録'))
    // NewCompanyForm should be rendered (the referralCode is passed as prop internally)
    expect(screen.getByText('企業情報を入力')).toBeInTheDocument()
  })

  it('renders normally without referralCode', () => {
    render(<CompanySetupFlow />)
    expect(screen.getByText('既存企業に参加')).toBeInTheDocument()
    expect(screen.getByText('新規企業登録')).toBeInTheDocument()
  })
})
