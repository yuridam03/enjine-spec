import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ApplyButton } from './ApplyButton'

vi.mock('./ApplyModal', () => ({
  ApplyModal: () => <div>modal</div>,
}))

describe('ApplyButton', () => {
  const baseProps = {
    projectId: 'prj_TEST000000000000000001',
    companyId: 'cmp_TEST000000000000000001',
    isOwnProject: false,
    companyStatus: 'active',
    existingApplicationStatus: null,
  } as const

  it('shows message-oriented membership guidance', () => {
    render(<ApplyButton {...baseProps} companyStatus={null} />)

    expect(screen.getByText('メッセージを送るには企業に所属する必要があります')).toBeInTheDocument()
  })

  it('shows message-oriented primary CTA', () => {
    render(<ApplyButton {...baseProps} />)

    expect(screen.getByRole('button', { name: 'メッセージを送る' })).toBeInTheDocument()
  })
})
