/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { PublishCommandInput } from '@aws-sdk/client-sns'

const mockSend = vi.fn<(input: unknown) => Promise<unknown>>()
vi.mock('@aws-sdk/client-sns', () => ({
  SNSClient: class {
    send = mockSend
  },
  PublishCommand: class {
    constructor(input: PublishCommandInput) {
      return input
    }
  },
}))

describe('sendSmsWithRetry', () => {
  beforeEach(() => {
    vi.stubEnv('AWS_REGION', 'ap-northeast-1')
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'AKIA_TEST')
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'secret-test')
    vi.stubEnv('AWS_SNS_SENDER_ID', 'ENJINE')
    mockSend.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('should send SMS successfully', async () => {
    mockSend.mockResolvedValue({ MessageId: 'msg_test' })

    const { sendSmsWithRetry } = await import('@/lib/auth/sms')
    await sendSmsWithRetry('+819012345678', '123456')

    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend).toHaveBeenCalledWith({
      PhoneNumber: '+819012345678',
      Message: '【建設円陣】認証コード: 123456\nこのコードは5分間有効です。',
      MessageAttributes: {
        'AWS.SNS.SMS.SenderID': {
          DataType: 'String',
          StringValue: 'ENJINE',
        },
        'AWS.SNS.SMS.SMSType': {
          DataType: 'String',
          StringValue: 'Transactional',
        },
      },
    })
  })

  it('should retry on 5xx and succeed', async () => {
    const error5xx = new Error('Server Error') as Error & {
      $metadata: { httpStatusCode: number }
    }
    error5xx.$metadata = { httpStatusCode: 500 }

    mockSend
      .mockRejectedValueOnce(error5xx)
      .mockRejectedValueOnce(error5xx)
      .mockResolvedValueOnce({ MessageId: 'msg_test' })

    const { sendSmsWithRetry } = await import('@/lib/auth/sms')
    await sendSmsWithRetry('+819012345678', '123456', 3, 0) // 0ms delay for tests

    expect(mockSend).toHaveBeenCalledTimes(3)
  })

  it('should throw after all retries on 5xx', async () => {
    const error5xx = new Error('Server Error') as Error & {
      $metadata: { httpStatusCode: number }
    }
    error5xx.$metadata = { httpStatusCode: 500 }

    mockSend.mockRejectedValue(error5xx)

    const { sendSmsWithRetry } = await import('@/lib/auth/sms')

    await expect(
      sendSmsWithRetry('+819012345678', '123456', 3, 0),
    ).rejects.toThrow('Server Error')

    // Initial attempt + 3 retries = 4 calls
    expect(mockSend).toHaveBeenCalledTimes(4)
  })

  it('should not retry on 4xx errors', async () => {
    const error4xx = new Error('Invalid number') as Error & {
      $metadata: { httpStatusCode: number }
    }
    error4xx.$metadata = { httpStatusCode: 400 }

    mockSend.mockRejectedValue(error4xx)

    const { sendSmsWithRetry } = await import('@/lib/auth/sms')

    await expect(
      sendSmsWithRetry('+819012345678', '123456', 3, 0),
    ).rejects.toThrow('Invalid number')

    expect(mockSend).toHaveBeenCalledTimes(1)
  })

  it('should treat throttling as retryable', async () => {
    const throttling = new Error('Throttled') as Error & { name: string }
    throttling.name = 'ThrottlingException'
    mockSend.mockRejectedValueOnce(throttling).mockResolvedValueOnce({ MessageId: 'msg_test' })

    const { sendSmsWithRetry } = await import('@/lib/auth/sms')
    await sendSmsWithRetry('+819012345678', '123456', 1, 0)

    expect(mockSend).toHaveBeenCalledTimes(2)
  })
})
