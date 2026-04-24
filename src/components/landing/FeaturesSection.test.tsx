import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FeaturesSection } from './FeaturesSection'

describe('FeaturesSection', () => {
  it('renders section heading', () => {
    render(<FeaturesSection />)
    expect(screen.getByText('建設円陣の3つの特徴')).toBeInTheDocument()
  })

  it('renders three feature cards', () => {
    render(<FeaturesSection />)
    expect(screen.getByText('企業・職人を探せる')).toBeInTheDocument()
    expect(screen.getByText('案件にマッチング')).toBeInTheDocument()
    expect(screen.getByText('評価で信頼を構築')).toBeInTheDocument()
  })

  it('renders feature descriptions', () => {
    render(<FeaturesSection />)
    expect(screen.getByText(/エリアや職種で建設企業を検索/)).toBeInTheDocument()
    expect(screen.getByText(/スキルや希望条件に合った案件/)).toBeInTheDocument()
    expect(screen.getByText(/取引後の相互評価で信頼を可視化/)).toBeInTheDocument()
  })

  it('uses font-serif for section heading', () => {
    render(<FeaturesSection />)
    const heading = screen.getByText('建設円陣の3つの特徴')
    expect(heading.className).toContain('font-serif')
  })
})
