import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SearchAssistPanel } from './SearchAssistPanel'

describe('SearchAssistPanel', () => {
  it('renders onboarding guidance when no filters are active', () => {
    render(<SearchAssistPanel activeFilters={[]} onClearAll={vi.fn()} />)

    expect(screen.getByText('最初の絞り込み')).toBeInTheDocument()
    expect(screen.getByText('職種・所在地・受注意欲の3つから始めると候補を狭めやすいです。')).toBeInTheDocument()
    expect(
      screen.getByText('既定では認証済みの企業だけを表示しています。未認証も含める時だけ検索条件を開いて切り替えてください。'),
    ).toBeInTheDocument()
  })

  it('renders active filters and clears them', () => {
    const handleClearAll = vi.fn()

    render(
      <SearchAssistPanel
        activeFilters={[
          { key: 'jobCategory', label: '職種: 大工' },
          { key: 'receivingInterest', label: '受注意欲: 今すぐ欲しい' },
        ]}
        onClearAll={handleClearAll}
      />
    )

    expect(screen.getByText('絞り込み中')).toBeInTheDocument()
    expect(screen.getByText('職種: 大工')).toBeInTheDocument()
    expect(screen.getByText('受注意欲: 今すぐ欲しい')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'すべて解除' }))

    expect(handleClearAll).toHaveBeenCalledTimes(1)
  })
})
