import type { NotificationType } from '@/types/domain'

export const NOTIFICATION_TEMPLATES: Record<NotificationType, {
  title: string
  bodyTemplate: string
}> = {
  new_application: {
    title: '新しいメッセージが届きました',
    bodyTemplate: '案件「{projectTitle}」にメッセージが届きました。応募管理から内容を確認してください。',
  },
  match_established: {
    title: 'マッチングが成立しました',
    bodyTemplate: '案件「{projectTitle}」でマッチングが成立しました',
  },
  new_message: {
    title: '新着メッセージ',
    bodyTemplate: '{senderName} からメッセージが届きました',
  },
  company_approved: {
    title: '企業登録が承認されました',
    bodyTemplate: 'おめでとうございます！企業の本登録が完了しました。全機能をご利用いただけます',
  },
  company_rejected: {
    title: '企業登録が差し戻されました',
    bodyTemplate: '企業登録の審査結果をご確認ください: {reason}',
  },
  project_approved: {
    title: '案件が公開されました',
    bodyTemplate: '案件「{projectTitle}」が承認され、公開されました',
  },
  project_rejected: {
    title: '案件が差し戻されました',
    bodyTemplate: '案件「{projectTitle}」の審査結果をご確認ください: {reason}',
  },
  job_posting_approved: {
    title: '求人掲載が承認されました',
    bodyTemplate: '求人「{jobTitle}」が承認され、公開されました',
  },
  job_posting_rejected: {
    title: '求人掲載が差し戻されました',
    bodyTemplate: '求人「{jobTitle}」の審査結果をご確認ください: {reason}',
  },
  anti_social_expiring: {
    title: '反社チェックの有効期限が近づいています',
    bodyTemplate: '反社チェックの有効期限が {daysLeft} 日後に切れます。更新をお願いします',
  },
  phone_reverification_required: {
    title: '電話番号の再認証が必要です',
    bodyTemplate: '電話番号が変更されました。新しい番号でSMS認証を行ってください',
  },
  identity_verified: {
    title: '本人確認が完了しました',
    bodyTemplate: '本人確認（Stripe Identity）が承認されました。認証済みバッジがプロフィールに表示されます',
  },
  identity_failed: {
    title: '本人確認に失敗しました',
    bodyTemplate: '本人確認の審査が通りませんでした。再度お試しいただけます',
  },
  anti_social_check_paid: {
    title: '反社チェックの決済が完了しました',
    bodyTemplate: '反社チェックの決済が完了しました。運営による審査をお待ちください',
  },
  review_received: {
    title: 'レビューが投稿されました',
    bodyTemplate: '案件「{projectTitle}」に関するレビューが投稿されました',
  },
  referral_success: {
    title: '紹介実績のお知らせ',
    bodyTemplate: '紹介した企業「{companyName}」が本登録されました',
  },
  job_posting_submitted: {
    title: '求人掲載依頼が提出されました',
    bodyTemplate: '求人「{jobTitle}」の審査をお願いします',
  },
  badge_application_submitted: {
    title: 'バッジ申請が提出されました',
    bodyTemplate: '{companyName} から{badgeType}バッジの申請がありました',
  },
  badge_application_approved: {
    title: 'バッジが承認されました',
    bodyTemplate: '{badgeType}バッジが承認されました。プロフィールに表示されます',
  },
  badge_application_rejected: {
    title: 'バッジ申請が差し戻されました',
    bodyTemplate: '{badgeType}バッジの申請が差し戻されました: {reason}',
  },
  badge_expiring: {
    title: 'バッジの有効期限が近づいています',
    bodyTemplate: '{badgeType}バッジの有効期限が {daysLeft} 日後に切れます。更新をお願いします',
  },
  purchase_order_sent: {
    title: '発注書が送付されました',
    bodyTemplate: '案件「{projectTitle}」の発注書が送付されました。内容をご確認ください',
  },
  purchase_order_approved: {
    title: '発注書が承認されました',
    bodyTemplate: '案件「{projectTitle}」の発注書が承認されました',
  },
  purchase_order_rejected: {
    title: '発注書が差し戻されました',
    bodyTemplate: '案件「{projectTitle}」の発注書が差し戻されました: {reason}',
  },
  purchase_order_cancelled: {
    title: '発注書が取り消されました',
    bodyTemplate: '案件「{projectTitle}」の発注書が取り消されました',
  },
  purchase_order_completed: {
    title: '発注書が完了しました',
    bodyTemplate: '案件「{projectTitle}」の発注書が完了しました',
  },
}
