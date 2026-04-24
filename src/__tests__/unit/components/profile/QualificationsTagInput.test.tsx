import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QualificationsTagInput } from '@/components/profile/QualificationsTagInput'

describe('QualificationsTagInput', () => {
  it('renders existing tags as badges', () => {
    render(
      <QualificationsTagInput
        value={['一級建築士', '電気工事士']}
        onChange={vi.fn()}
      />
    )
    expect(screen.getByText('一級建築士')).toBeInTheDocument()
    expect(screen.getByText('電気工事士')).toBeInTheDocument()
  })

  it('adds a tag on Enter key press', () => {
    const onChange = vi.fn()
    render(<QualificationsTagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('資格名を入力')
    fireEvent.change(input, { target: { value: '一級建築士' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith(['一級建築士'])
  })

  it('adds a tag on button click', () => {
    const onChange = vi.fn()
    render(<QualificationsTagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('資格名を入力')
    fireEvent.change(input, { target: { value: '電気工事士' } })

    const addButton = screen.getByRole('button', { name: '追加' })
    fireEvent.click(addButton)

    expect(onChange).toHaveBeenCalledWith(['電気工事士'])
  })

  it('removes a tag on × click', () => {
    const onChange = vi.fn()
    render(
      <QualificationsTagInput
        value={['一級建築士', '電気工事士']}
        onChange={onChange}
      />
    )

    const removeButtons = screen.getAllByRole('button', { name: '×' })
    fireEvent.click(removeButtons[0])

    expect(onChange).toHaveBeenCalledWith(['電気工事士'])
  })

  it('rejects duplicate input', () => {
    const onChange = vi.fn()
    render(
      <QualificationsTagInput value={['一級建築士']} onChange={onChange} />
    )

    const input = screen.getByPlaceholderText('資格名を入力')
    fireEvent.change(input, { target: { value: '一級建築士' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText('既に追加済みです')).toBeInTheDocument()
  })

  it('ignores empty string input', () => {
    const onChange = vi.fn()
    render(<QualificationsTagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('資格名を入力')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows error when exceeding 50 items', () => {
    const onChange = vi.fn()
    const fiftyItems = Array.from({ length: 50 }, (_, i) => `資格${i + 1}`)
    render(
      <QualificationsTagInput value={fiftyItems} onChange={onChange} />
    )

    const input = screen.getByPlaceholderText('資格名を入力')
    fireEvent.change(input, { target: { value: '資格51' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText('資格は最大50件までです')).toBeInTheDocument()
  })

  it('disables input and buttons when disabled prop is true', () => {
    render(
      <QualificationsTagInput
        value={['一級建築士']}
        onChange={vi.fn()}
        disabled
      />
    )

    expect(screen.getByPlaceholderText('資格名を入力')).toBeDisabled()
    expect(screen.getByRole('button', { name: '追加' })).toBeDisabled()
  })

  it('clears input after successful add', () => {
    const onChange = vi.fn()
    render(<QualificationsTagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('資格名を入力') as HTMLInputElement
    fireEvent.change(input, { target: { value: '一級建築士' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(input.value).toBe('')
  })
})
