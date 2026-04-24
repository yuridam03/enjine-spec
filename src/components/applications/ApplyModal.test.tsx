import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApplyModal } from './ApplyModal'

const fetchMock = vi.fn()
global.fetch = fetchMock

describe('ApplyModal', () => {
  beforeEach(() => {
    fetchMock.mockReset()
  })

  it('shows message-oriented modal copy', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          members: [{ id: 'usr_1', displayName: '田中太郎', jobCategory: '足場' }],
        }),
    })

    render(
      <ApplyModal
        projectId="prj_TEST000000000000000001"
        companyId="cmp_TEST000000000000000001"
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('この案件にメッセージを送る')).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'メッセージを送信する' })).toBeInTheDocument()
  })
})
