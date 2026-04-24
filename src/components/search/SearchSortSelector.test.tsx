import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SearchSortSelector } from './SearchSortSelector'

describe('SearchSortSelector', () => {
  it('shows descriptive sort labels and forwards changes', () => {
    const handleChange = vi.fn()

    render(<SearchSortSelector value="receiving_interest" onChange={handleChange} />)

    expect(screen.getByText('並び順')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '受注意欲が高い順' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '評価が高い順' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '新着順' })).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: '並び順' }), {
      target: { value: 'rating' },
    })

    expect(handleChange).toHaveBeenCalledWith('rating')
  })
})
