import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { JobPostingStatusBadge } from '@/components/job-postings/JobPostingStatusBadge'

describe('JobPostingStatusBadge', () => {
  it('renders draft status', () => {
    render(<JobPostingStatusBadge status="draft" />)
    expect(screen.getByText('下書き')).toBeInTheDocument()
  })

  it('renders under_review status', () => {
    render(<JobPostingStatusBadge status="under_review" />)
    expect(screen.getByText('審査中')).toBeInTheDocument()
  })

  it('renders published status', () => {
    render(<JobPostingStatusBadge status="published" />)
    expect(screen.getByText('公開中')).toBeInTheDocument()
  })

  it('renders rejected status', () => {
    render(<JobPostingStatusBadge status="rejected" />)
    expect(screen.getByText('差し戻し')).toBeInTheDocument()
  })

  it('renders closed status', () => {
    render(<JobPostingStatusBadge status="closed" />)
    expect(screen.getByText('掲載終了')).toBeInTheDocument()
  })

  it('renders unknown status as-is', () => {
    render(<JobPostingStatusBadge status="unknown" />)
    expect(screen.getByText('unknown')).toBeInTheDocument()
  })
})
