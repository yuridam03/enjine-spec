/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ParticipantList } from './ParticipantList'

vi.mock('next/image', () => ({
  default: ({
    alt,
    src,
    ...props
  }: {
    alt: string
    src: string
    [key: string]: unknown
  }) => <img alt={alt} src={src} {...props} />,
}))

vi.mock('./AddParticipantModal', () => ({
  AddParticipantModal: () => <div>add-participant-modal</div>,
}))

describe('ParticipantList', () => {
  const participants = [
    {
      id: 'usr_current',
      displayName: '自分',
      avatarUrl: null,
      companyId: 'cmp_own',
      companyName: '自社',
    },
    {
      id: 'usr_same_company',
      displayName: '同僚',
      avatarUrl: null,
      companyId: 'cmp_own',
      companyName: '自社',
    },
    {
      id: 'usr_other_company',
      displayName: '相手先',
      avatarUrl: null,
      companyId: 'cmp_other',
      companyName: '他社',
    },
  ]

  it('shows the remove button only for other participants from the same company', () => {
    render(
      <ParticipantList
        chatRoomId="chrm_test"
        participants={participants}
        currentUserId="usr_current"
        currentUserCompanyId="cmp_own"
        companyIds={['cmp_own', 'cmp_other']}
        onParticipantsChanged={vi.fn()}
      />
    )

    const currentRow = screen.getByText('自分').closest('div.flex.items-center.justify-between')
    const sameCompanyRow = screen.getByText('同僚').closest('div.flex.items-center.justify-between')
    const otherCompanyRow = screen.getByText('相手先').closest('div.flex.items-center.justify-between')

    expect(currentRow).not.toBeNull()
    expect(sameCompanyRow).not.toBeNull()
    expect(otherCompanyRow).not.toBeNull()

    expect(currentRow).not.toContainElement(screen.queryByRole('button', { name: '除外' }))
    expect(sameCompanyRow?.querySelector('button')).toHaveTextContent('除外')
    expect(otherCompanyRow?.querySelector('button')).toBeNull()
  })
})
