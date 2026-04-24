/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Supabase mock ---
const insertMock = vi.fn()
const selectMock = vi.fn()
const eqMock = vi.fn()
const singleMock = vi.fn()

function createChain() {
  const chain: Record<string, unknown> = {}
  chain.select = (...args: unknown[]) => { selectMock(...args); return chain }
  chain.insert = (...args: unknown[]) => { insertMock(...args); return chain }
  chain.eq = (...args: unknown[]) => { eqMock(...args); return chain }
  chain.single = () => singleMock()
  chain.then = (resolve: (v: unknown) => void) => resolve(insertResult)
  return chain
}

let insertResult: { data: unknown; error: unknown } = { data: null, error: null }

const fromMock = vi.fn(() => createChain())

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: fromMock,
  }),
}))

vi.mock('@/lib/id', () => ({
  generatePrefixedId: vi.fn(() => 'ntf_TESTID00000000000000000'),
  ID_PREFIXES: { notification: 'ntf' },
}))

// Import after mocks
const { createNotification, createNotificationsForCompany, createNotificationsForChatParticipants } = await import('@/lib/notifications/service')

describe('createNotification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    insertResult = { data: null, error: null }
  })

  it('inserts a notification with correct parameters', async () => {
    insertResult = { data: null, error: null }

    await createNotification({
      userId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'new_message',
      title: '新着メッセージ',
      body: 'テストメッセージ',
      referenceId: 'chrm_BBBBBBBBBBBBBBBBBBBBBB',
    })

    expect(fromMock).toHaveBeenCalledWith('notifications')
    expect(insertMock).toHaveBeenCalledWith({
      id: 'ntf_TESTID00000000000000000',
      user_id: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'new_message',
      title: '新着メッセージ',
      body: 'テストメッセージ',
      reference_id: 'chrm_BBBBBBBBBBBBBBBBBBBBBB',
      is_read: false,
    })
  })

  it('sets reference_id to null when not provided', async () => {
    insertResult = { data: null, error: null }

    await createNotification({
      userId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'company_approved',
      title: '企業登録が承認されました',
      body: '全機能をご利用いただけます',
    })

    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ reference_id: null })
    )
  })

  it('does not throw on insert error (fire-and-forget)', async () => {
    insertResult = { data: null, error: { message: 'DB error' } }
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(createNotification({
      userId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'new_message',
      title: 'Test',
      body: 'Test',
    })).resolves.toBeUndefined()

    consoleSpy.mockRestore()
  })
})

describe('createNotificationsForCompany', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    insertResult = { data: null, error: null }
  })

  it('fetches company users and creates notifications for each', async () => {
    const users = [
      { id: 'usr_AAAAAAAAAAAAAAAAAAAAAA' },
      { id: 'usr_BBBBBBBBBBBBBBBBBBBBBB' },
    ]

    // Mock chain for select users, then insert notifications
    let callCount = 0
    fromMock.mockImplementation(() => {
      callCount++
      const chain: Record<string, unknown> = {}
      chain.select = (...args: unknown[]) => { selectMock(...args); return chain }
      chain.insert = (...args: unknown[]) => { insertMock(...args); return chain }
      chain.eq = (...args: unknown[]) => { eqMock(...args); return chain }
      chain.then = (resolve: (v: unknown) => void) => {
        if (callCount === 1) {
          // First call: select users
          resolve({ data: users, error: null })
        } else {
          // Second call: insert notifications
          resolve({ data: null, error: null })
        }
      }
      return chain
    })

    await createNotificationsForCompany({
      companyId: 'cmp_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'company_approved',
      title: '企業登録が承認されました',
      body: '全機能をご利用いただけます',
    })

    expect(fromMock).toHaveBeenCalledWith('users')
    expect(fromMock).toHaveBeenCalledWith('notifications')
    expect(insertMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ user_id: 'usr_AAAAAAAAAAAAAAAAAAAAAA' }),
        expect.objectContaining({ user_id: 'usr_BBBBBBBBBBBBBBBBBBBBBB' }),
      ])
    )
  })
})

describe('createNotificationsForChatParticipants', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates notifications for participants excluding sender', async () => {
    const chatRoom = {
      participant_user_ids: [
        'usr_AAAAAAAAAAAAAAAAAAAAAA',
        'usr_BBBBBBBBBBBBBBBBBBBBBB',
        'usr_CCCCCCCCCCCCCCCCCCCCCC',
      ],
    }

    fromMock.mockImplementation(() => {
      const chain: Record<string, unknown> = {}
      chain.select = (...args: unknown[]) => { selectMock(...args); return chain }
      chain.insert = (...args: unknown[]) => { insertMock(...args); return chain }
      chain.eq = (...args: unknown[]) => { eqMock(...args); return chain }
      chain.single = () => {
        return Promise.resolve({ data: chatRoom, error: null })
      }
      chain.then = (resolve: (v: unknown) => void) => {
        resolve({ data: null, error: null })
      }
      return chain
    })

    await createNotificationsForChatParticipants({
      chatRoomId: 'chrm_AAAAAAAAAAAAAAAAAAAAAA',
      excludeUserId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'new_message',
      title: '新着メッセージ',
      body: 'テスト',
      referenceId: 'chrm_AAAAAAAAAAAAAAAAAAAAAA',
    })

    // Should insert for B and C, not A (excluded)
    expect(insertMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ user_id: 'usr_BBBBBBBBBBBBBBBBBBBBBB' }),
        expect.objectContaining({ user_id: 'usr_CCCCCCCCCCCCCCCCCCCCCC' }),
      ])
    )
    // Should not include the excluded user
    const insertCall = insertMock.mock.calls[0][0]
    expect(insertCall).toHaveLength(2)
    expect(insertCall.every((r: { user_id: string }) => r.user_id !== 'usr_AAAAAAAAAAAAAAAAAAAAAA')).toBe(true)
  })
})
