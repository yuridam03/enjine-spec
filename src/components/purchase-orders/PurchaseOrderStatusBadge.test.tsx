import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PurchaseOrderStatusBadge } from './PurchaseOrderStatusBadge'

describe('PurchaseOrderStatusBadge', () => {
  it('renders localized labels for known statuses', () => {
    render(
      <div>
        <PurchaseOrderStatusBadge status="draft" />
        <PurchaseOrderStatusBadge status="sent" />
        <PurchaseOrderStatusBadge status="sent" audience="receiving" />
        <PurchaseOrderStatusBadge status="approved" />
        <PurchaseOrderStatusBadge status="rejected" />
        <PurchaseOrderStatusBadge status="completed" />
        <PurchaseOrderStatusBadge status="cancelled" />
      </div>
    )

    expect(screen.getByText('下書き')).toBeTruthy()
    expect(screen.getByText('送信済み')).toBeTruthy()
    expect(screen.getByText('受信済み')).toBeTruthy()
    expect(screen.getByText('承認済み')).toBeTruthy()
    expect(screen.getByText('差し戻し')).toBeTruthy()
    expect(screen.getByText('完了')).toBeTruthy()
    expect(screen.getByText('取消')).toBeTruthy()
  })
})
