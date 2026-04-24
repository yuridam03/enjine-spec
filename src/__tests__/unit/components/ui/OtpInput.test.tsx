import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { OtpInput } from '@/components/ui/OtpInput'

describe('OtpInput', () => {
  it('renders 6 input fields', () => {
    render(<OtpInput onChange={vi.fn()} />)
    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(6)
  })

  it('accepts numeric input and auto-focuses next field', () => {
    render(<OtpInput onChange={vi.fn()} />)
    const inputs = screen.getAllByRole('textbox')

    fireEvent.change(inputs[0], { target: { value: '1' } })
    expect(inputs[0]).toHaveValue('1')
    expect(document.activeElement).toBe(inputs[1])
  })

  it('rejects non-numeric input', () => {
    render(<OtpInput onChange={vi.fn()} />)
    const inputs = screen.getAllByRole('textbox')

    fireEvent.change(inputs[0], { target: { value: 'a' } })
    expect(inputs[0]).toHaveValue('')
  })

  it('moves focus to previous field on Backspace when current is empty', () => {
    render(<OtpInput onChange={vi.fn()} />)
    const inputs = screen.getAllByRole('textbox')

    // Fill first two digits
    fireEvent.change(inputs[0], { target: { value: '1' } })
    fireEvent.change(inputs[1], { target: { value: '2' } })

    // Clear second and press Backspace
    fireEvent.change(inputs[1], { target: { value: '' } })
    fireEvent.keyDown(inputs[1], { key: 'Backspace' })
    expect(document.activeElement).toBe(inputs[0])
  })

  it('handles 6-digit paste across all fields', () => {
    const onChange = vi.fn()
    render(<OtpInput onChange={onChange} />)
    const inputs = screen.getAllByRole('textbox')

    fireEvent.paste(inputs[0], {
      clipboardData: { getData: () => '123456' },
    })

    expect(inputs[0]).toHaveValue('1')
    expect(inputs[1]).toHaveValue('2')
    expect(inputs[2]).toHaveValue('3')
    expect(inputs[3]).toHaveValue('4')
    expect(inputs[4]).toHaveValue('5')
    expect(inputs[5]).toHaveValue('6')
    expect(onChange).toHaveBeenCalledWith('123456')
  })

  it('calls onChange on every digit change including 6-digit completion', () => {
    const onChange = vi.fn()
    render(<OtpInput onChange={onChange} />)
    const inputs = screen.getAllByRole('textbox')

    for (let i = 0; i < 6; i++) {
      fireEvent.change(inputs[i], { target: { value: String(i + 1) } })
    }

    // onChange called for each digit
    expect(onChange).toHaveBeenCalledTimes(6)
    // Last call is with complete 6-digit code
    expect(onChange).toHaveBeenLastCalledWith('123456')
  })

  it('calls onChange with partial code when digit is deleted', () => {
    const onChange = vi.fn()
    render(<OtpInput onChange={onChange} />)
    const inputs = screen.getAllByRole('textbox')

    // Enter 3 digits
    fireEvent.change(inputs[0], { target: { value: '1' } })
    fireEvent.change(inputs[1], { target: { value: '2' } })
    fireEvent.change(inputs[2], { target: { value: '3' } })

    // Delete digit at index 2
    fireEvent.change(inputs[2], { target: { value: '' } })

    // onChange should be called with partial code (digit removed)
    expect(onChange).toHaveBeenLastCalledWith('12')
  })

  it('disables all inputs when disabled prop is true', () => {
    render(<OtpInput onChange={vi.fn()} disabled />)
    const inputs = screen.getAllByRole('textbox')
    inputs.forEach((input) => {
      expect(input).toBeDisabled()
    })
  })

  it('shows error styling when error prop is true', () => {
    render(<OtpInput onChange={vi.fn()} error />)
    const inputs = screen.getAllByRole('textbox')
    inputs.forEach((input) => {
      expect(input.className).toContain('border-red')
    })
  })

  it('strips non-numeric characters from pasted text', () => {
    const onChange = vi.fn()
    render(<OtpInput onChange={onChange} />)
    const inputs = screen.getAllByRole('textbox')

    fireEvent.paste(inputs[0], {
      clipboardData: { getData: () => '12-34-56' },
    })

    expect(inputs[0]).toHaveValue('1')
    expect(inputs[1]).toHaveValue('2')
    expect(inputs[2]).toHaveValue('3')
    expect(inputs[3]).toHaveValue('4')
    expect(inputs[4]).toHaveValue('5')
    expect(inputs[5]).toHaveValue('6')
    expect(onChange).toHaveBeenCalledWith('123456')
  })
})
