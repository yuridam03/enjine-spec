import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HowItWorksSection } from './HowItWorksSection'

describe('HowItWorksSection', () => {
  it('renders section heading', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('ご利用の流れ')).toBeInTheDocument()
  })

  it('renders business flow heading', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('企業の方')).toBeInTheDocument()
  })

  it('renders worker flow heading', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('職人・協力会社の方')).toBeInTheDocument()
  })

  it('renders business steps', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('案件を投稿')).toBeInTheDocument()
    expect(screen.getByText('応募を確認・マッチング')).toBeInTheDocument()
  })

  it('renders worker steps', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('企業・案件を検索')).toBeInTheDocument()
    expect(screen.getByText('応募・取引開始')).toBeInTheDocument()
  })

  it('renders step numbers', () => {
    render(<HowItWorksSection />)
    // Each flow has 3 steps (1, 2, 3) × 2 flows = 6 step numbers
    const stepNumbers = screen.getAllByText(/^[123]$/)
    expect(stepNumbers.length).toBe(6)
  })
})
