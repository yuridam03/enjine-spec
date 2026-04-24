import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripeClient } from '@/lib/stripe/client'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. 認証チェック
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 },
    )
  }

  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 },
    )
  }

  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Only company admin can apply for anti-social check' },
      { status: 403 },
    )
  }

  const supabase = createAdminClient()

  // 2. 企業ステータス確認
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, status, anti_social_check_status, anti_social_check_expires_at')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  if (company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company required for anti-social check' },
      { status: 403 },
    )
  }

  // 3. 反社チェックステータス確認
  if (company.anti_social_check_status === 'pending') {
    return NextResponse.json(
      { error: 'Anti-social check is already in progress' },
      { status: 400 },
    )
  }

  if (company.anti_social_check_status === 'verified') {
    // Allow re-apply if expired (before cron resets status)
    const isExpired = company.anti_social_check_expires_at
      ? new Date(company.anti_social_check_expires_at) < new Date()
      : false
    if (!isExpired) {
      return NextResponse.json(
        { error: 'Anti-social check is already verified' },
        { status: 400 },
      )
    }
  }

  // 4. 既存の payment_pending レコードをクリーンアップ（expired session の再申請対応）
  await supabase
    .from('anti_social_checks')
    .delete()
    .eq('company_id', user.company_id)
    .eq('status', 'payment_pending')

  // 5. 新しい反社チェックレコードを作成
  const priceJpy = parseInt(process.env.ANTISOCIAL_CHECK_PRICE_JPY || '10000', 10)
  if (!Number.isFinite(priceJpy) || priceJpy <= 0) {
    console.error('Invalid ANTISOCIAL_CHECK_PRICE_JPY:', process.env.ANTISOCIAL_CHECK_PRICE_JPY)
    return NextResponse.json(
      { error: 'Price configuration error' },
      { status: 500 },
    )
  }
  const checkId = generatePrefixedId(ID_PREFIXES.antiSocialCheck)

  const { data: checkRecord, error: insertError } = await supabase
    .from('anti_social_checks')
    .insert({
      id: checkId,
      company_id: user.company_id,
      amount: priceJpy,
      status: 'payment_pending',
    })
    .select('id')
    .single()

  if (insertError || !checkRecord) {
    console.error('Failed to create anti-social check record:', insertError)
    return NextResponse.json(
      { error: 'Failed to create anti-social check record' },
      { status: 500 },
    )
  }

  // 6. Stripe Checkout Session を作成
  const stripe = getStripeClient()
  const priceId = process.env.STRIPE_ANTISOCIAL_CHECK_PRICE_ID
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  const lineItems = priceId
    ? [{ price: priceId, quantity: 1 }]
    : [
        {
          price_data: {
            currency: 'jpy' as const,
            unit_amount: priceJpy,
            product_data: { name: '反社チェック' },
          },
          quantity: 1,
        },
      ]

  let session
  try {
    session = await stripe.checkout.sessions.create({
      mode: 'payment' as const,
      line_items: lineItems,
      metadata: {
        anti_social_check_id: checkRecord.id,
        company_id: user.company_id,
      },
      client_reference_id: user.company_id,
      success_url: `${appUrl}/antisocial-check/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/antisocial-check/cancel`,
    })
  } catch (err) {
    console.error('Failed to create Stripe checkout session:', err)
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 },
    )
  }

  if (!session.url) {
    console.error('Stripe checkout session created without URL:', session.id)
    return NextResponse.json(
      { error: 'Checkout session URL not available' },
      { status: 502 },
    )
  }

  // 7. stripe_checkout_session_id を保存
  const { error: updateError } = await supabase
    .from('anti_social_checks')
    .update({ stripe_checkout_session_id: session.id })
    .eq('id', checkRecord.id)

  if (updateError) {
    console.error('Failed to update checkout session id:', updateError)
  }

  return NextResponse.json({ checkoutUrl: session.url })
}
