import type { NotificationType } from '@/types/domain'

export interface LineNotificationData {
  projectTitle?: string
  applicantCompanyName?: string
  partnerCompanyName?: string
  senderName?: string
  reason?: string
  jobTitle?: string
  [key: string]: string | undefined
}

export const LINE_MESSAGE_TEMPLATES: Record<
  NotificationType,
  (data: LineNotificationData) => string
> = {
  new_application: (data) =>
    `【新着メッセージ】案件「${data.projectTitle ?? ''}」にメッセージが届きました。応募管理からご確認ください。`,
  match_established: (data) =>
    `【マッチング成立】${data.projectTitle ?? ''} で ${data.partnerCompanyName ?? ''} とマッチングが成立しました。`,
  new_message: (data) =>
    `【新着メッセージ】${data.senderName ?? ''} さんからメッセージが届きました。`,
  company_approved: () =>
    '【企業承認】貴社の登録が承認されました。全機能をご利用いただけます。',
  company_rejected: (data) =>
    `【企業差し戻し】登録内容に修正が必要です。理由: ${data.reason ?? ''}`,
  project_approved: (data) =>
    `【案件承認】「${data.projectTitle ?? ''}」が公開されました。`,
  project_rejected: (data) =>
    `【案件差し戻し】「${data.projectTitle ?? ''}」に修正が必要です。理由: ${data.reason ?? ''}`,
  job_posting_approved: (data) =>
    `【求人承認】「${data.jobTitle ?? ''}」が公開されました。`,
  job_posting_rejected: (data) =>
    `【求人差し戻し】「${data.jobTitle ?? ''}」に修正が必要です。理由: ${data.reason ?? ''}`,
  anti_social_expiring: () =>
    '【反社チェック期限】反社チェックの有効期限が近づいています。更新をお願いします。',
  phone_reverification_required: () =>
    '【電話番号再認証】電話番号の再認証が必要です。アプリを開いて手続きしてください。',
  identity_verified: () =>
    '【本人確認完了】本人確認が承認されました。認証済みバッジがプロフィールに表示されます。',
  identity_failed: () =>
    '【本人確認失敗】本人確認の審査が通りませんでした。再度お試しいただけます。',
  anti_social_check_paid: () =>
    '【反社チェック決済完了】反社チェックの決済が完了しました。運営による審査をお待ちください。',
  review_received: (data) =>
    `【レビュー投稿】案件「${data.projectTitle ?? ''}」に関するレビューが投稿されました。`,
  referral_success: (data) =>
    `【紹介実績】紹介した企業「${data.companyName ?? ''}」が本登録されました。`,
  job_posting_submitted: (data) =>
    `【求人審査依頼】「${data.jobTitle ?? ''}」の審査をお願いします。`,
  badge_application_submitted: (data) =>
    `【バッジ申請】${data.companyName ?? ''} から${data.badgeType ?? ''}バッジの申請がありました。`,
  badge_application_approved: (data) =>
    `【バッジ承認】${data.badgeType ?? ''}バッジが承認されました。プロフィールに表示されます。`,
  badge_application_rejected: (data) =>
    `【バッジ差し戻し】${data.badgeType ?? ''}バッジの申請が差し戻されました。理由: ${data.reason ?? ''}`,
  badge_expiring: (data) =>
    `【バッジ期限】${data.badgeType ?? ''}バッジの有効期限が近づいています。更新をお願いします。`,
  purchase_order_sent: (data) =>
    `【発注書送付】案件「${data.projectTitle ?? ''}」の発注書が送付されました。内容をご確認ください。`,
  purchase_order_approved: (data) =>
    `【発注書承認】案件「${data.projectTitle ?? ''}」の発注書が承認されました。`,
  purchase_order_rejected: (data) =>
    `【発注書差し戻し】案件「${data.projectTitle ?? ''}」の発注書が差し戻されました。理由: ${data.reason ?? ''}`,
  purchase_order_cancelled: (data) =>
    `【発注書取消】案件「${data.projectTitle ?? ''}」の発注書が取り消されました。`,
  purchase_order_completed: (data) =>
    `【発注書完了】案件「${data.projectTitle ?? ''}」の発注書が完了しました。`,
}

export function generateLineMessage(
  type: NotificationType,
  data: LineNotificationData,
): string {
  return LINE_MESSAGE_TEMPLATES[type](data)
}
