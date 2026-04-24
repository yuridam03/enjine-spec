import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import TermsPage, { metadata } from './page'

describe('TermsPage', () => {
  it('renders the terms title and core sections', async () => {
    const page = await TermsPage()

    render(page)

    expect(screen.getByRole('heading', { level: 1, name: '利用規約' })).toBeInTheDocument()
    expect(screen.getByText('第1条（目的）')).toBeInTheDocument()
    expect(screen.getAllByText(/建設円陣、建設円陣PLUS、建設円陣ONE/).length).toBeGreaterThan(0)
  })

  it('exports metadata for the terms route', () => {
    expect(metadata.title).toBe('利用規約 | 建設円陣')
  })
})
