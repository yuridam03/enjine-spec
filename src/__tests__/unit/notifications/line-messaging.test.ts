/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// --- LINE bot-sdk mock ---
const {
  pushMessageMock,
  userSingleMock,
  userEqMock,
  userSelectMock,
  providerMaybeSingleMock,
  providerEqProviderMock,
  providerEqUserMock,
  providerSelectMock,
  fromMock,
} = vi.hoisted(() => {
  const pushMessageMock = vi.fn()
  const userSingleMock = vi.fn()
  const userEqMock = vi.fn(() => ({ single: userSingleMock }))
  const userSelectMock = vi.fn(() => ({ eq: userEqMock }))
  const providerMaybeSingleMock = vi.fn()
  const providerEqProviderMock = vi.fn(() => ({
    maybeSingle: providerMaybeSingleMock,
  }))
  const providerEqUserMock = vi.fn(() => ({ eq: providerEqProviderMock }))
  const providerSelectMock = vi.fn(() => ({ eq: providerEqUserMock }))
  const fromMock = vi.fn((table: string) => {
    if (table === 'users') {
      return { select: userSelectMock }
    }

    if (table === 'user_auth_providers') {
      return { select: providerSelectMock }
    }

    throw new Error(`Unexpected table: ${table}`)
  })
  return {
    pushMessageMock,
    userSingleMock,
    userEqMock,
    userSelectMock,
    providerMaybeSingleMock,
    providerEqProviderMock,
    providerEqUserMock,
    providerSelectMock,
    fromMock,
  }
})

vi.mock('@line/bot-sdk', () => ({
  messagingApi: {
    MessagingApiClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
      this.pushMessage = pushMessageMock
    }),
  },
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: fromMock,
  }),
}))

vi.mock('@/lib/notifications/line-templates', () => ({
  generateLineMessage: vi.fn(() => '【テスト】テストメッセージです。'),
}))

// Import after mocks
import { sendLineNotification, pushLineMessage, _resetClient } from '@/lib/notifications/line-messaging'

const originalEnv = process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN

describe('sendLineNotification', () => {
  beforeEach(() => {
    pushMessageMock.mockClear()
    fromMock.mockClear()
    userSelectMock.mockClear()
    userEqMock.mockClear()
    userSingleMock.mockClear()
    providerSelectMock.mockClear()
    providerEqUserMock.mockClear()
    providerEqProviderMock.mockClear()
    providerMaybeSingleMock.mockClear()
    _resetClient()
    process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN = 'test-token'
  })

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN
    } else {
      process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN = originalEnv
    }
  })

  it('sends LINE notification for user with notifications enabled', async () => {
    userSingleMock.mockResolvedValue({
      data: { line_user_id: 'U1234567890', line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: { provider_user_id: 'U1234567890' },
      error: null,
    })
    pushMessageMock.mockResolvedValue({})

    await sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {
      senderName: '田中太郎',
    })

    expect(fromMock).toHaveBeenCalledWith('users')
    expect(userSelectMock).toHaveBeenCalledWith(
      'line_user_id, line_notification_enabled',
    )
    expect(userEqMock).toHaveBeenCalledWith('id', 'usr_AAAAAAAAAAAAAAAAAAAAAA')
    expect(pushMessageMock).toHaveBeenCalledWith({
      to: 'U1234567890',
      messages: [{ type: 'text', text: '【テスト】テストメッセージです。' }],
    })
  })

  it('skips notification when line_notification_enabled is false', async () => {
    userSingleMock.mockResolvedValue({
      data: { line_user_id: 'U1234567890', line_notification_enabled: false },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: { provider_user_id: 'U1234567890' },
      error: null,
    })

    await sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})

    expect(pushMessageMock).not.toHaveBeenCalled()
  })

  it('skips notification when line_user_id is null', async () => {
    userSingleMock.mockResolvedValue({
      data: { line_user_id: null, line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: null,
      error: null,
    })

    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})

    expect(pushMessageMock).not.toHaveBeenCalled()
    consoleSpy.mockRestore()
  })

  it('skips notification when line_user_id is empty string', async () => {
    userSingleMock.mockResolvedValue({
      data: { line_user_id: '', line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: null,
      error: null,
    })

    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})

    expect(pushMessageMock).not.toHaveBeenCalled()
    consoleSpy.mockRestore()
  })

  it('does not throw when user is not found', async () => {
    userSingleMock.mockResolvedValue({
      data: null,
      error: { message: 'not found' },
    })

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      sendLineNotification('usr_NONEXISTENT000000000', 'new_message', {}),
    ).resolves.toBeUndefined()
    consoleSpy.mockRestore()
  })

  it('does not throw on LINE API client error (400/403 - user blocked)', async () => {
    userSingleMock.mockResolvedValue({
      data: { line_user_id: 'U1234567890', line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: { provider_user_id: 'U1234567890' },
      error: null,
    })
    pushMessageMock.mockRejectedValue({ statusCode: 400, message: 'Bad request' })

    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(
      sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {}),
    ).resolves.toBeUndefined()
    consoleSpy.mockRestore()
  })

  it('retries on 5xx server error', async () => {
    vi.useFakeTimers()
    userSingleMock.mockResolvedValue({
      data: { line_user_id: 'U1234567890', line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: { provider_user_id: 'U1234567890' },
      error: null,
    })
    pushMessageMock
      .mockRejectedValueOnce({ statusCode: 500, message: 'Server error' })
      .mockResolvedValueOnce({})

    const promise = sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})
    await vi.advanceTimersByTimeAsync(2000)
    await promise

    expect(pushMessageMock).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('does not throw after max retries on 5xx', async () => {
    vi.useFakeTimers()
    userSingleMock.mockResolvedValue({
      data: { line_user_id: 'U1234567890', line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: { provider_user_id: 'U1234567890' },
      error: null,
    })
    pushMessageMock.mockRejectedValue({ statusCode: 500, message: 'Server error' })

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const promise = sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})
    // Advance through all retry delays: 1s + 2s + 4s
    await vi.advanceTimersByTimeAsync(10000)
    await expect(promise).resolves.toBeUndefined()

    // 1 initial + 3 retries = 4
    expect(pushMessageMock).toHaveBeenCalledTimes(4)
    consoleSpy.mockRestore()
    vi.useRealTimers()
  })

  it('skips notification when env token is not set', async () => {
    delete process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN
    _resetClient()

    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})

    expect(pushMessageMock).not.toHaveBeenCalled()
    expect(fromMock).not.toHaveBeenCalled()
    consoleSpy.mockRestore()
  })

  it('logs mirror drift and still uses users.line_user_id for delivery', async () => {
    userSingleMock.mockResolvedValue({
      data: { line_user_id: 'U_users_value', line_notification_enabled: true },
      error: null,
    })
    providerMaybeSingleMock.mockResolvedValue({
      data: { provider_user_id: 'U_provider_value' },
      error: null,
    })
    pushMessageMock.mockResolvedValue({})

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    await sendLineNotification('usr_AAAAAAAAAAAAAAAAAAAAAA', 'new_message', {})

    expect(consoleSpy).toHaveBeenCalledWith(
      'LINE notification mirror mismatch detected:',
      {
        userId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
        userLineUserId: 'U_users_value',
        providerLineUserId: 'U_provider_value',
      },
    )
    expect(pushMessageMock).toHaveBeenCalledWith({
      to: 'U_users_value',
      messages: [{ type: 'text', text: '【テスト】テストメッセージです。' }],
    })

    consoleSpy.mockRestore()
  })
})

describe('pushLineMessage', () => {
  beforeEach(() => {
    pushMessageMock.mockClear()
    _resetClient()
    process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN = 'test-token'
  })

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN
    } else {
      process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN = originalEnv
    }
  })

  it('sends message to LINE user directly', async () => {
    pushMessageMock.mockResolvedValue({})

    await pushLineMessage('U1234567890', 'テスト直接メッセージ')

    expect(pushMessageMock).toHaveBeenCalledWith({
      to: 'U1234567890',
      messages: [{ type: 'text', text: 'テスト直接メッセージ' }],
    })
  })
})
