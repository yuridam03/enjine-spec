import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProjectSearchFilter } from './ProjectSearchFilter'

describe('ProjectSearchFilter', () => {
  it('resets to default verified-only state', () => {
    const handleSearch = vi.fn()

    render(
      <ProjectSearchFilter
        initialValues={{
          location: '東京都',
          verifiedOnly: false,
        }}
        onSearch={handleSearch}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'リセット' }))

    expect(handleSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        location: '',
        verifiedOnly: true,
      }),
    )
  })

  it('submits the verifiedOnly opt-out state', () => {
    const handleSearch = vi.fn()

    render(<ProjectSearchFilter onSearch={handleSearch} />)

    fireEvent.click(screen.getByRole('button', { name: /検索条件/ }))
    fireEvent.click(screen.getByLabelText('認証済み企業のみ'))
    fireEvent.click(screen.getByRole('button', { name: '検索' }))

    expect(handleSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        verifiedOnly: false,
      }),
    )
  })
})
