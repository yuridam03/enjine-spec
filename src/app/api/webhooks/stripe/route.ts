import { NextRequest, NextResponse } from 'next/server'
import { logger } from '@/lib/monitoring'
import { getStripeClient } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'
import type Stripe from 'stripe'

// Stripe SDK は Node.js 専用
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const stripe = getStripeClient()

  // 1. 署名検証
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json(
      { error: 'Missing stripe-signature header' },
      { status: 400 },
    )
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    logger.error('STRIPE_WEBHOOK_SECRET is not configured', {
      service: 'stripe-webhook',
      action: 'validate_webhook_secret',
    })
    return NextResponse.json(
      { error: 'Webhook secret not configured' },
      { status: 500 },
    )
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err) {
    logger.error('Webhook signature verification failed', {
      service: 'stripe-webhook',
      action: 'verify_signature',
      error: err,
    })
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // 2. イベントルーティング
  // event.type を string として比較（SDK 型定義に expired が含まれないため）
  const eventType = event.type as string
  switch (eventType) {
    case 'identity.verification_session.verified':
      await handleVerified(
        event.data.object as Stripe.Identity.VerificationSession,
      )
      break
    case 'identity.verification_session.requires_input':
    case 'identity.verification_session.canceled':
    case 'identity.verification_session.expired':
      await handleFailed(
        event.data.object as Stripe.Identity.VerificationSession,
      )
      break
    case 'checkout.session.completed':
      await handleCheckoutCompleted(
        event.data.object as Stripe.Checkout.Session,
      )
      break
    case 'checkout.session.expired':
      handleCheckoutExpired(
        event.data.object as Stripe.Checkout.Session,
      )
      break
    default:
      break
  }

  // 3. Stripe に 200 返却（受信確認）
  return NextResponse.json({ received: true })
}

async function handleVerified(
  session: Stripe.Identity.VerificationSession,
) {
  const companyId = session.metadata?.companyId
  if (!companyId) {
    logger.error('Webhook companyId not found in session metadata', {
      service: 'stripe-webhook',
      action: 'handle_verified',
      sessionId: session.id,
    })
    return
  }

  const supabase = createAdminClient()

  // 冪等性チェック: session_id 一致 + ステータス確認
  const { data: company, error: selectError } = await supabase
    .from('companies')
    .select('id, identity_verification_status, stripe_identity_session_id')
    .eq('id', companyId)
    .single()

  if (selectError) {
    logger.error('Webhook failed to fetch company', {
      service: 'stripe-webhook',
      action: 'handle_verified',
      companyId,
      error: selectError,
    })
    return
  }

  if (!company) {
    logger.error('Webhook company not found', {
      service: 'stripe-webhook',
      action: 'handle_verified',
      companyId,
    })
    return
  }

  if (company.stripe_identity_session_id !== session.id) {
    logger.warn('Webhook session_id mismatch', {
      service: 'stripe-webhook',
      action: 'handle_verified',
      companyId,
      expected: company.stripe_identity_session_id,
      received: session.id,
    })
    return
  }

  if (company.identity_verification_status === 'verified') {
    // 既に verified — 冪等（再処理不要）
    return
  }

  // DB 更新
  const { error } = await supabase
    .from('companies')
    .update({ identity_verification_status: 'verified' })
    .eq('id', companyId)

  if (error) {
    logger.error('Webhook failed to update verification status', {
      service: 'stripe-webhook',
      action: 'handle_verified',
      companyId,
      error,
    })
    return
  }

  // 通知送信（失敗しても 200 返却 — DB 更新済みのため通知ロストを許容）
  try {
    await createNotificationsForCompany({
      companyId,
      type: 'identity_verified',
      title: '本人確認が完了しました',
      body: '本人確認（Stripe Identity）が承認されました。認証済みバッジがプロフィールに表示されます',
      referenceId: companyId,
    })

    await sendLineNotificationsForCompany(companyId, 'identity_verified', {})
  } catch (notifyErr) {
    logger.error('Webhook notification sending failed', {
      service: 'stripe-webhook',
      action: 'handle_verified',
      companyId,
      error: notifyErr,
    })
  }
}

/**
 * 共通の失敗ハンドラ（requires_input, canceled, expired で使用）
 * ステータス遷移ガード: verified 済みの場合は downgrade しない
 */
async function handleFailed(
  session: Stripe.Identity.VerificationSession,
) {
  const companyId = session.metadata?.companyId
  if (!companyId) {
    logger.error('Webhook companyId not found in session metadata', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      sessionId: session.id,
    })
    return
  }

  const supabase = createAdminClient()

  // 冪等性チェック
  const { data: company, error: selectError } = await supabase
    .from('companies')
    .select('id, identity_verification_status, stripe_identity_session_id')
    .eq('id', companyId)
    .single()

  if (selectError) {
    logger.error('Webhook failed to fetch company', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      companyId,
      error: selectError,
    })
    return
  }

  if (!company) {
    logger.error('Webhook company not found', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      companyId,
    })
    return
  }

  if (company.stripe_identity_session_id !== session.id) {
    logger.warn('Webhook session_id mismatch', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      companyId,
      expected: company.stripe_identity_session_id,
      received: session.id,
    })
    return
  }

  // ステータス遷移ガード: verified は downgrade しない
  if (company.identity_verification_status === 'verified') {
    logger.warn('Webhook ignoring failed event for already verified company', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      companyId,
    })
    return
  }

  if (company.identity_verification_status === 'failed') {
    // 既に failed — 冪等
    return
  }

  // DB 更新
  const { error } = await supabase
    .from('companies')
    .update({ identity_verification_status: 'failed' })
    .eq('id', companyId)

  if (error) {
    logger.error('Webhook failed to update verification status', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      companyId,
      error,
    })
    return
  }

  // 通知送信（失敗しても 200 返却 — DB 更新済みのため通知ロストを許容）
  try {
    await createNotificationsForCompany({
      companyId,
      type: 'identity_failed',
      title: '本人確認に失敗しました',
      body: '本人確認の審査が通りませんでした。再度お試しいただけます',
      referenceId: companyId,
    })

    await sendLineNotificationsForCompany(companyId, 'identity_failed', {})
  } catch (notifyErr) {
    logger.error('Webhook notification sending failed', {
      service: 'stripe-webhook',
      action: 'handle_failed',
      companyId,
      error: notifyErr,
    })
  }
}

/**
 * checkout.session.completed — 反社チェック決済完了
 */
async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session,
) {
  // 未払いは無視
  if (session.payment_status !== 'paid') {
    logger.info('Webhook checkout session not paid, skipping', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      sessionId: session.id,
      paymentStatus: session.payment_status,
    })
    return
  }

  const antiSocialCheckId = session.metadata?.anti_social_check_id
  if (!antiSocialCheckId) {
    logger.info('Webhook missing anti_social_check_id in metadata, skipping', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      sessionId: session.id,
    })
    return
  }

  const supabase = createAdminClient()

  // レコード取得
  const { data: checkRecord, error: selectError } = await supabase
    .from('anti_social_checks')
    .select('id, status, company_id')
    .eq('id', antiSocialCheckId)
    .single()

  if (selectError || !checkRecord) {
    logger.error('Webhook anti_social_check record not found', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      antiSocialCheckId,
      error: selectError,
    })
    return
  }

  // べき等性: 既に paid 以降なら処理スキップ
  if (checkRecord.status !== 'payment_pending') {
    logger.info('Webhook anti_social_check already processed', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      antiSocialCheckId,
      currentStatus: checkRecord.status,
    })
    return
  }

  // 企業ステータス確認
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, status')
    .eq('id', checkRecord.company_id)
    .single()

  if (companyError || !company || company.status !== 'active') {
    logger.warn('Webhook company not active, skipping checkout processing', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      companyId: checkRecord.company_id,
      companyStatus: company?.status,
    })
    return
  }

  // anti_social_checks を paid に更新
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null

  const { error: updateCheckError } = await supabase
    .from('anti_social_checks')
    .update({
      status: 'paid',
      stripe_payment_intent_id: paymentIntentId,
    })
    .eq('id', antiSocialCheckId)

  if (updateCheckError) {
    logger.error('Webhook failed to update anti_social_check status', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      antiSocialCheckId,
      error: updateCheckError,
    })
    return
  }

  // companies の anti_social_check_status を pending に更新
  const { error: updateCompanyError } = await supabase
    .from('companies')
    .update({ anti_social_check_status: 'pending' })
    .eq('id', checkRecord.company_id)

  if (updateCompanyError) {
    logger.error('Webhook failed to update company anti_social_check_status', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      companyId: checkRecord.company_id,
      error: updateCompanyError,
    })
  }

  // 通知（失敗しても 200）
  try {
    await createNotificationsForCompany({
      companyId: checkRecord.company_id,
      type: 'anti_social_check_paid',
      title: '反社チェックの決済が完了しました',
      body: '反社チェックの決済が完了しました。運営による審査をお待ちください',
      referenceId: antiSocialCheckId,
    })

    await sendLineNotificationsForCompany(
      checkRecord.company_id,
      'anti_social_check_paid',
      {},
    )
  } catch (notifyErr) {
    logger.error('Webhook notification sending failed', {
      service: 'stripe-webhook',
      action: 'handle_checkout_completed',
      companyId: checkRecord.company_id,
      error: notifyErr,
    })
  }
}

/**
 * checkout.session.expired — 決済セッション期限切れ
 * payment_pending レコードはそのまま保持（再申請時に cleanup する）
 */
function handleCheckoutExpired(
  session: Stripe.Checkout.Session,
) {
  const antiSocialCheckId = session.metadata?.anti_social_check_id
  logger.info('Webhook checkout session expired', {
    service: 'stripe-webhook',
    action: 'handle_checkout_expired',
    sessionId: session.id,
    antiSocialCheckId,
  })
}
