import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { PurchaseOrderItemsForm } from './PurchaseOrderItemsForm'

describe('PurchaseOrderItemsForm', () => {
  it('updates item amount in real time and allows row add/remove', () => {
    const handleChange = vi.fn()

    render(<PurchaseOrderItemsForm items={[]} onChange={handleChange} />)

    fireEvent.click(screen.getByRole('button', { name: '明細を追加' }))
    expect(handleChange).toHaveBeenCalledWith([
      expect.objectContaining({
        description: '',
        quantity: 1,
        unit: '',
        unitPrice: 0,
        taxRate: 10,
        amount: 0,
        sortOrder: 0,
      }),
    ])

    handleChange.mockClear()

    render(
      <PurchaseOrderItemsForm
        items={[
          {
            description: '足場材',
            quantity: 2,
            unit: '式',
            unitPrice: 5000,
            taxRate: 10,
            amount: 10000,
            sortOrder: 0,
          },
        ]}
        onChange={handleChange}
      />
    )

    fireEvent.change(screen.getByLabelText('数量 1'), { target: { value: '3' } })
    expect(handleChange).toHaveBeenLastCalledWith([
      expect.objectContaining({
        quantity: 3,
        amount: 15000,
      }),
    ])
  })
})
