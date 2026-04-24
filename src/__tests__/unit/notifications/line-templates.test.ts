/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { generateLineMessage, LINE_MESSAGE_TEMPLATES } from '@/lib/notifications/line-templates'
import type { NotificationType } from '@/types/domain'

describe('LINE_MESSAGE_TEMPLATES', () => {
  const allTypes: NotificationType[] = [
    'new_application',
    'match_established',
    'new_message',
    'company_approved',
    'company_rejected',
    'project_approved',
    'project_rejected',
    'job_posting_approved',
    'job_posting_rejected',
    'anti_social_expiring',
    'phone_reverification_required',
    'purchase_order_sent',
    'purchase_order_approved',
    'purchase_order_rejected',
    'purchase_order_cancelled',
    'purchase_order_completed',
  ]

  it('has a template for every NotificationType', () => {
    for (const type of allTypes) {
      expect(LINE_MESSAGE_TEMPLATES[type]).toBeDefined()
      expect(typeof LINE_MESSAGE_TEMPLATES[type]).toBe('function')
    }
  })
})

describe('generateLineMessage', () => {
  it('generates new_application message', () => {
    const msg = generateLineMessage('new_application', {
      projectTitle: 'テスト案件',
      applicantCompanyName: '株式会社テスト',
    })
    expect(msg).toContain('新着メッセージ')
    expect(msg).toContain('テスト案件')
    expect(msg).toContain('応募管理')
  })

  it('generates match_established message', () => {
    const msg = generateLineMessage('match_established', {
      projectTitle: '建設工事A',
      partnerCompanyName: '株式会社パートナー',
    })
    expect(msg).toContain('マッチング成立')
    expect(msg).toContain('建設工事A')
    expect(msg).toContain('株式会社パートナー')
  })

  it('generates new_message message', () => {
    const msg = generateLineMessage('new_message', {
      senderName: '田中太郎',
    })
    expect(msg).toContain('新着メッセージ')
    expect(msg).toContain('田中太郎')
  })

  it('generates company_approved message', () => {
    const msg = generateLineMessage('company_approved', {})
    expect(msg).toContain('企業承認')
  })

  it('generates company_rejected message', () => {
    const msg = generateLineMessage('company_rejected', {
      reason: '書類不備',
    })
    expect(msg).toContain('企業差し戻し')
    expect(msg).toContain('書類不備')
  })

  it('generates project_approved message', () => {
    const msg = generateLineMessage('project_approved', {
      projectTitle: '新築工事',
    })
    expect(msg).toContain('案件承認')
    expect(msg).toContain('新築工事')
  })

  it('generates project_rejected message', () => {
    const msg = generateLineMessage('project_rejected', {
      projectTitle: '修繕工事',
      reason: '内容不足',
    })
    expect(msg).toContain('案件差し戻し')
    expect(msg).toContain('修繕工事')
    expect(msg).toContain('内容不足')
  })

  it('generates job_posting_approved message', () => {
    const msg = generateLineMessage('job_posting_approved', {
      jobTitle: '電気工事士募集',
    })
    expect(msg).toContain('求人承認')
    expect(msg).toContain('電気工事士募集')
  })

  it('generates job_posting_rejected message', () => {
    const msg = generateLineMessage('job_posting_rejected', {
      jobTitle: '配管工募集',
      reason: '給与記載なし',
    })
    expect(msg).toContain('求人差し戻し')
    expect(msg).toContain('配管工募集')
    expect(msg).toContain('給与記載なし')
  })

  it('generates anti_social_expiring message', () => {
    const msg = generateLineMessage('anti_social_expiring', {})
    expect(msg).toContain('反社チェック期限')
  })

  it('generates phone_reverification_required message', () => {
    const msg = generateLineMessage('phone_reverification_required', {})
    expect(msg).toContain('電話番号再認証')
  })

  it('generates purchase_order_sent message', () => {
    const msg = generateLineMessage('purchase_order_sent', {
      projectTitle: '足場工事',
    })
    expect(msg).toContain('発注書送付')
    expect(msg).toContain('足場工事')
  })

  it('generates purchase_order_approved message', () => {
    const msg = generateLineMessage('purchase_order_approved', {
      projectTitle: '内装工事',
    })
    expect(msg).toContain('発注書承認')
    expect(msg).toContain('内装工事')
  })

  it('generates purchase_order_rejected message', () => {
    const msg = generateLineMessage('purchase_order_rejected', {
      projectTitle: '解体工事',
      reason: '金額差異',
    })
    expect(msg).toContain('発注書差し戻し')
    expect(msg).toContain('解体工事')
    expect(msg).toContain('金額差異')
  })

  it('generates purchase_order_cancelled message', () => {
    const msg = generateLineMessage('purchase_order_cancelled', {
      projectTitle: '塗装工事',
    })
    expect(msg).toContain('発注書取消')
    expect(msg).toContain('塗装工事')
  })

  it('generates purchase_order_completed message', () => {
    const msg = generateLineMessage('purchase_order_completed', {
      projectTitle: '改修工事',
    })
    expect(msg).toContain('発注書完了')
    expect(msg).toContain('改修工事')
  })

  it('handles missing data gracefully without throwing', () => {
    // Even with empty data, all templates should produce a string
    const allTypes: NotificationType[] = [
      'new_application', 'match_established', 'new_message',
      'company_approved', 'company_rejected', 'project_approved',
      'project_rejected', 'job_posting_approved', 'job_posting_rejected',
      'anti_social_expiring', 'phone_reverification_required',
      'purchase_order_sent', 'purchase_order_approved',
      'purchase_order_rejected', 'purchase_order_cancelled',
      'purchase_order_completed',
    ]
    for (const type of allTypes) {
      expect(() => generateLineMessage(type, {})).not.toThrow()
      const result = generateLineMessage(type, {})
      expect(typeof result).toBe('string')
      expect(result.length).toBeGreaterThan(0)
    }
  })
})
