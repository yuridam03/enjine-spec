import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as Sentry from '@sentry/nextjs'
import { logger } from '@/lib/monitoring'

const scope = {
  setTag: vi.fn(),
  setExtra: vi.fn(),
  setLevel: vi.fn(),
}

vi.mock('@sentry/nextjs', () => ({
  getClient: vi.fn(),
  withScope: vi.fn((callback: (mockScope: typeof scope) => void) => callback(scope)),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}))

describe('logger', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('captures error logs with tags and extras when Sentry is initialized', () => {
    vi.mocked(Sentry.getClient).mockReturnValue({} as never)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('signature mismatch')

    logger.error('Stripe webhook signature verification failed', {
      service: 'stripe',
      action: 'webhook.verify',
      companyId: 'company_1',
      userId: 'user_1',
      attempt: 2,
      error,
    })

    expect(consoleErrorSpy).toHaveBeenCalledWith('Stripe webhook signature verification failed', {
      service: 'stripe',
      action: 'webhook.verify',
      companyId: 'company_1',
      userId: 'user_1',
      attempt: 2,
      error,
    })
    expect(scope.setTag).toHaveBeenCalledWith('service', 'stripe')
    expect(scope.setTag).toHaveBeenCalledWith('action', 'webhook.verify')
    expect(scope.setExtra).toHaveBeenCalledWith('companyId', 'company_1')
    expect(scope.setExtra).toHaveBeenCalledWith('userId', 'user_1')
    expect(scope.setExtra).toHaveBeenCalledWith('attempt', 2)
    expect(Sentry.captureException).toHaveBeenCalledWith(error)

    consoleErrorSpy.mockRestore()
  })

  it('captures warning logs as warning messages when Sentry is initialized', () => {
    vi.mocked(Sentry.getClient).mockReturnValue({} as never)
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    logger.warn('Salary format invalid, skipping validation', {
      service: 'feed',
      action: 'stanby.generate',
      jobPostingId: 'job_1',
    })

    expect(consoleWarnSpy).toHaveBeenCalledWith('Salary format invalid, skipping validation', {
      service: 'feed',
      action: 'stanby.generate',
      jobPostingId: 'job_1',
    })
    expect(scope.setLevel).toHaveBeenCalledWith('warning')
    expect(Sentry.captureMessage).toHaveBeenCalledWith('Salary format invalid, skipping validation', 'warning')

    consoleWarnSpy.mockRestore()
  })

  it('logs info messages to console only', () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

    logger.info('Cron completed', {
      service: 'cron',
      action: 'antisocial-check-expiry',
      notified: 3,
      expired: 1,
    })

    expect(consoleLogSpy).toHaveBeenCalledWith('Cron completed', {
      service: 'cron',
      action: 'antisocial-check-expiry',
      notified: 3,
      expired: 1,
    })
    expect(Sentry.withScope).not.toHaveBeenCalled()
    expect(Sentry.captureMessage).not.toHaveBeenCalled()
    expect(Sentry.captureException).not.toHaveBeenCalled()

    consoleLogSpy.mockRestore()
  })

  it('falls back to console output when Sentry is not initialized', () => {
    vi.mocked(Sentry.getClient).mockReturnValue(null as never)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    logger.error('Stripe webhook signature verification failed', {
      service: 'stripe',
      action: 'webhook.verify',
      error: new Error('signature mismatch'),
    })

    expect(consoleErrorSpy).toHaveBeenCalled()
    expect(Sentry.withScope).not.toHaveBeenCalled()
    expect(Sentry.captureException).not.toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })
})
