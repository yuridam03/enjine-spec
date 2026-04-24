import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { CompanySetupFlow } from '@/components/auth/CompanySetupFlow'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

global.fetch = vi.fn()

describe('CompanySetupFlow', () => {
  it('renders selection step initially', () => {
    render(<CompanySetupFlow />)
    expect(screen.getByText('既存企業に参加')).toBeInTheDocument()
    expect(screen.getByText('新規企業登録')).toBeInTheDocument()
  })

  it('shows invite code form when "既存企業に参加" is clicked', () => {
    render(<CompanySetupFlow />)
    fireEvent.click(screen.getByText('既存企業に参加'))
    expect(screen.getByText('招待コードを入力')).toBeInTheDocument()
  })

  it('shows new company form when "新規企業登録" is clicked', () => {
    render(<CompanySetupFlow />)
    fireEvent.click(screen.getByText('新規企業登録'))
    expect(screen.getByText('企業情報を入力')).toBeInTheDocument()
  })

  it('returns to selection when "戻る" is clicked from invite step', () => {
    render(<CompanySetupFlow />)
    fireEvent.click(screen.getByText('既存企業に参加'))
    fireEvent.click(screen.getByText('戻る'))
    expect(screen.getByText('既存企業に参加')).toBeInTheDocument()
    expect(screen.getByText('新規企業登録')).toBeInTheDocument()
  })

  it('returns to selection when "戻る" is clicked from new company step', () => {
    render(<CompanySetupFlow />)
    fireEvent.click(screen.getByText('新規企業登録'))
    fireEvent.click(screen.getByText('戻る'))
    expect(screen.getByText('既存企業に参加')).toBeInTheDocument()
    expect(screen.getByText('新規企業登録')).toBeInTheDocument()
  })
})
