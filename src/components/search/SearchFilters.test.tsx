import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SearchFilters } from './SearchFilters'

describe('SearchFilters', () => {
  it('disables availableTo until availableFrom is set and clears it when availableFrom is removed', () => {
    const handleSearch = vi.fn()

    render(
      <SearchFilters
        initialValues={{
          availableFrom: '2026-03-01',
          availableTo: '2026-03-10',
        }}
        onSearch={handleSearch}
      />
    )

    const availableFromInput = screen.getByLabelText('対応可能日程（開始）')
    const availableToInput = screen.getByLabelText('対応可能日程（終了）')

    expect(availableToInput).not.toBeDisabled()
    expect(availableToInput).toHaveValue('2026-03-10')

    fireEvent.change(availableFromInput, { target: { value: '' } })

    expect(availableToInput).toBeDisabled()
    expect(availableToInput).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: '検索' }))

    expect(handleSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        availableFrom: '',
        availableTo: '',
      })
    )
  })

  it('resets to default verified-only state instead of clearing it completely', () => {
    const handleSearch = vi.fn()

    render(
      <SearchFilters
        initialValues={{
          verifiedOnly: false,
          location: '東京都',
        }}
        onSearch={handleSearch}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'リセット' }))

    expect(handleSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        location: '',
        verifiedOnly: true,
        badgeTypes: [],
      }),
    )
  })

  it('turns verifiedOnly off and disables the checkbox when badgeTypes are selected', () => {
    const handleSearch = vi.fn()

    render(<SearchFilters onSearch={handleSearch} />)

    fireEvent.click(screen.getByRole('button', { name: /検索条件/ }))

    const verifiedOnlyCheckbox = screen.getByLabelText('認証済み企業のみ')
    expect(verifiedOnlyCheckbox).toBeChecked()
    expect(verifiedOnlyCheckbox).not.toBeDisabled()

    fireEvent.click(screen.getByRole('checkbox', { name: /CCUS登録/ }))

    expect(verifiedOnlyCheckbox).not.toBeChecked()
    expect(verifiedOnlyCheckbox).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: '検索' }))

    expect(handleSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        verifiedOnly: false,
        badgeTypes: ['ccus'],
      }),
    )
  })
})
