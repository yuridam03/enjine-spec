/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'

import { NOTIFICATION_TEMPLATES } from '@/lib/notifications/templates'

describe('NOTIFICATION_TEMPLATES', () => {
  it('uses message-oriented copy for new_application', () => {
    expect(NOTIFICATION_TEMPLATES.new_application.title).toBe('新しいメッセージが届きました')
    expect(NOTIFICATION_TEMPLATES.new_application.bodyTemplate).toBe(
      '案件「{projectTitle}」にメッセージが届きました。応募管理から内容を確認してください。',
    )
  })

  it('includes completed purchase order copy', () => {
    expect(NOTIFICATION_TEMPLATES.purchase_order_completed).toEqual({
      title: '発注書が完了しました',
      bodyTemplate: '案件「{projectTitle}」の発注書が完了しました',
    })
  })
})
