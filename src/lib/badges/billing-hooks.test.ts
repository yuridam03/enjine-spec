import { describe, it, expect, vi, beforeEach } from 'vitest'
import { onBadgeApproved, onAllBadgesExpired } from './billing-hooks'
import type { BillingHookContext } from './billing-hooks'

describe('onBadgeApproved', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('logs billing trigger for first badge', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const ctx: BillingHookContext = {
      companyId: 'comp_001',
      badgeType: 'corporate',
      isFirstBadge: true,
      totalVerifiedCount: 1,
    }

    await onBadgeApproved(ctx)

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('[billing-hook] First badge approved')
    )
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('comp_001')
    )
  })

  it('does not log billing trigger for non-first badge', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const ctx: BillingHookContext = {
      companyId: 'comp_002',
      badgeType: 'ccus',
      isFirstBadge: false,
      totalVerifiedCount: 3,
    }

    await onBadgeApproved(ctx)

    expect(spy).not.toHaveBeenCalledWith(
      expect.stringContaining('First badge approved')
    )
  })

  it('resolves without error', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const ctx: BillingHookContext = {
      companyId: 'comp_003',
      badgeType: 'insurance',
      isFirstBadge: true,
      totalVerifiedCount: 1,
    }

    await expect(onBadgeApproved(ctx)).resolves.toBeUndefined()
  })
})

describe('onAllBadgesExpired', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('logs cancellation trigger', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})

    await onAllBadgesExpired('comp_004')

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('[billing-hook] All badges expired')
    )
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('comp_004')
    )
  })

  it('resolves without error', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await expect(onAllBadgesExpired('comp_005')).resolves.toBeUndefined()
  })
})
