import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StatsSection } from './StatsSection'

describe('StatsSection', () => {
  it('renders section heading', () => {
    render(<StatsSection />)
    expect(screen.getByText('多くの建設企業に選ばれています')).toBeInTheDocument()
  })

  it('renders stat values', () => {
    render(<StatsSection />)
    expect(screen.getByText('100+')).toBeInTheDocument()
    expect(screen.getByText('500+')).toBeInTheDocument()
    expect(screen.getByText('98%')).toBeInTheDocument()
  })

  it('renders stat labels', () => {
    render(<StatsSection />)
    expect(screen.getByText('登録企業数')).toBeInTheDocument()
    expect(screen.getByText('公開案件数')).toBeInTheDocument()
    expect(screen.getByText('利用者満足度')).toBeInTheDocument()
  })

  it('uses font-serif for section heading', () => {
    render(<StatsSection />)
    const heading = screen.getByText('多くの建設企業に選ばれています')
    expect(heading.className).toContain('font-serif')
  })
})
