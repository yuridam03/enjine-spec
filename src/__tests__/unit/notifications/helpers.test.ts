/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  notificationRowToResponse,
  getNotificationLink,
  formatRelativeTime,
} from '@/lib/notifications/helpers'
import type { NotificationType } from '@/types/domain'

describe('notificationRowToResponse', () => {
  it('converts DB row (snake_case) to camelCase response', () => {
    const row = {
      id: 'ntf_ABCDEFGHIJKLMNOPQRSTUv',
      user_id: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'new_message',
      title: '新着メッセージ',
      body: 'テストメッセージが届きました',
      reference_id: 'chrm_BBBBBBBBBBBBBBBBBBBBBB',
      is_read: false,
      created_at: '2026-03-13T10:00:00.000Z',
    }
    const result = notificationRowToResponse(row)
    expect(result).toEqual({
      id: 'ntf_ABCDEFGHIJKLMNOPQRSTUv',
      userId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'new_message',
      title: '新着メッセージ',
      body: 'テストメッセージが届きました',
      referenceId: 'chrm_BBBBBBBBBBBBBBBBBBBBBB',
      isRead: false,
      createdAt: '2026-03-13T10:00:00.000Z',
    })
  })

  it('handles null reference_id', () => {
    const row = {
      id: 'ntf_ABCDEFGHIJKLMNOPQRSTUv',
      user_id: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      type: 'company_approved',
      title: '企業登録が承認されました',
      body: '全機能をご利用いただけます',
      reference_id: null,
      is_read: true,
      created_at: '2026-03-13T10:00:00.000Z',
    }
    const result = notificationRowToResponse(row)
    expect(result.referenceId).toBeNull()
    expect(result.isRead).toBe(true)
  })
})

describe('getNotificationLink', () => {
  const testCases: { type: NotificationType; refId: string | null; expected: string }[] = [
    { type: 'new_application', refId: 'prj_AAAAAAAAAAAAAAAAAAAAAA', expected: '/projects/prj_AAAAAAAAAAAAAAAAAAAAAA/applications' },
    { type: 'new_application', refId: null, expected: '/projects' },
    { type: 'match_established', refId: null, expected: '/messages' },
    { type: 'new_message', refId: 'chrm_AAAAAAAAAAAAAAAAAAAAAA', expected: '/messages/chrm_AAAAAAAAAAAAAAAAAAAAAA' },
    { type: 'new_message', refId: null, expected: '/messages' },
    { type: 'company_approved', refId: null, expected: '/company' },
    { type: 'company_rejected', refId: null, expected: '/company' },
    { type: 'anti_social_expiring', refId: null, expected: '/company' },
    { type: 'project_approved', refId: 'prj_BBBBBBBBBBBBBBBBBBBBBB', expected: '/projects/prj_BBBBBBBBBBBBBBBBBBBBBB' },
    { type: 'project_approved', refId: null, expected: '/projects' },
    { type: 'project_rejected', refId: 'prj_CCCCCCCCCCCCCCCCCCCCCC', expected: '/projects/prj_CCCCCCCCCCCCCCCCCCCCCC' },
    { type: 'project_rejected', refId: null, expected: '/projects' },
    { type: 'job_posting_approved', refId: 'jpst_AAAAAAAAAAAAAAAAAAAAAA', expected: '/job-postings/jpst_AAAAAAAAAAAAAAAAAAAAAA' },
    { type: 'job_posting_approved', refId: null, expected: '/job-postings' },
    { type: 'job_posting_rejected', refId: 'jpst_BBBBBBBBBBBBBBBBBBBBBB', expected: '/job-postings/jpst_BBBBBBBBBBBBBBBBBBBBBB' },
    { type: 'job_posting_rejected', refId: null, expected: '/job-postings' },
    { type: 'phone_reverification_required', refId: null, expected: '/auth/register' },
    { type: 'purchase_order_sent', refId: 'po_AAAAAAAAAAAAAAAAAAAAAA', expected: '/purchase-orders/po_AAAAAAAAAAAAAAAAAAAAAA' },
    { type: 'purchase_order_approved', refId: 'po_BBBBBBBBBBBBBBBBBBBBBB', expected: '/purchase-orders/po_BBBBBBBBBBBBBBBBBBBBBB' },
    { type: 'purchase_order_rejected', refId: 'po_CCCCCCCCCCCCCCCCCCCCCC', expected: '/purchase-orders/po_CCCCCCCCCCCCCCCCCCCCCC' },
    { type: 'purchase_order_cancelled', refId: 'po_DDDDDDDDDDDDDDDDDDDDDD', expected: '/purchase-orders/po_DDDDDDDDDDDDDDDDDDDDDD' },
    { type: 'purchase_order_completed', refId: 'po_EEEEEEEEEEEEEEEEEEEEEE', expected: '/purchase-orders/po_EEEEEEEEEEEEEEEEEEEEEE' },
    { type: 'purchase_order_completed', refId: null, expected: '/purchase-orders' },
  ]

  testCases.forEach(({ type, refId, expected }) => {
    it(`returns "${expected}" for type="${type}" refId=${refId}`, () => {
      expect(getNotificationLink(type, refId)).toBe(expected)
    })
  })
})

describe('formatRelativeTime', () => {
  it('returns "たった今" for less than 1 minute ago', () => {
    const now = new Date()
    const seconds30Ago = new Date(now.getTime() - 30 * 1000)
    expect(formatRelativeTime(seconds30Ago)).toBe('たった今')
  })

  it('returns "X分前" for minutes ago', () => {
    const now = new Date()
    const min5Ago = new Date(now.getTime() - 5 * 60 * 1000)
    expect(formatRelativeTime(min5Ago)).toBe('5分前')
  })

  it('returns "X時間前" for hours ago', () => {
    const now = new Date()
    const hours3Ago = new Date(now.getTime() - 3 * 60 * 60 * 1000)
    expect(formatRelativeTime(hours3Ago)).toBe('3時間前')
  })

  it('returns "X日前" for days ago', () => {
    const now = new Date()
    const days2Ago = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
    expect(formatRelativeTime(days2Ago)).toBe('2日前')
  })

  it('returns "X週間前" for weeks ago', () => {
    const now = new Date()
    const weeks2Ago = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
    expect(formatRelativeTime(weeks2Ago)).toBe('2週間前')
  })

  it('returns "Xヶ月前" for months ago', () => {
    const now = new Date()
    const months3Ago = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
    expect(formatRelativeTime(months3Ago)).toBe('3ヶ月前')
  })
})
