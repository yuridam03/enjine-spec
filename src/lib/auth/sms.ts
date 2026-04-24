import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'

let snsClient: SNSClient | null = null

function getSnsClient() {
  if (snsClient) {
    return snsClient
  }

  const region = process.env.AWS_REGION || 'ap-northeast-1'
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY

  snsClient = new SNSClient({
    region,
    credentials:
      accessKeyId && secretAccessKey
        ? {
            accessKeyId,
            secretAccessKey,
          }
        : undefined,
  })

  return snsClient
}

function isRetryable(error: unknown): boolean {
  const name = (error as { name?: string })?.name
  const httpStatusCode = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
    ?.httpStatusCode

  if (
    name &&
    [
      'InternalErrorException',
      'KMSThrottlingException',
      'ServiceUnavailableException',
      'ThrottledException',
      'Throttling',
      'ThrottlingException',
      'TooManyRequestsException',
    ].includes(name)
  ) {
    return true
  }

  return httpStatusCode === 429 || (typeof httpStatusCode === 'number' && httpStatusCode >= 500)
}

function buildMessageAttributes() {
  const senderId = process.env.AWS_SNS_SENDER_ID?.trim()

  return {
    ...(senderId
      ? {
          'AWS.SNS.SMS.SenderID': {
            DataType: 'String',
            StringValue: senderId,
          },
        }
      : {}),
    'AWS.SNS.SMS.SMSType': {
      DataType: 'String',
      StringValue: 'Transactional',
    },
  }
}

export async function sendSmsWithRetry(
  to: string,
  code: string,
  maxRetries: number = 3,
  baseDelayMs: number = 1000,
): Promise<void> {
  const client = getSnsClient()
  const body = `【建設円陣】認証コード: ${code}\nこのコードは5分間有効です。`

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await client.send(
        new PublishCommand({
          PhoneNumber: to,
          Message: body,
          MessageAttributes: buildMessageAttributes(),
        }),
      )
      return
    } catch (error: unknown) {
      if (!isRetryable(error) || attempt === maxRetries) {
        throw error
      }

      if (baseDelayMs > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, baseDelayMs * Math.pow(2, attempt)),
        )
      }
    }
  }
}
