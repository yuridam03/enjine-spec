import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripeClient } from '@/lib/stripe/client'

// Stripe SDK requires Node.js runtime (not Edge)
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. Authentication
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  // 2. Authorization: admin role only
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Only company admin can perform identity verification' },
      { status: 403 }
    )
  }

  // 3. Company status check
  const supabase = createAdminClient()
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, status, identity_verification_status, stripe_identity_session_id')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  if (company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company required for identity verification' },
      { status: 403 }
    )
  }

  // 4. Prevent duplicate execution (pending → check Stripe session for stuck recovery)
  if (company.identity_verification_status === 'pending') {
    if (company.stripe_identity_session_id) {
      try {
        const stripe = getStripeClient()
        const existingSession = await stripe.identity.verificationSessions.retrieve(
          company.stripe_identity_session_id
        )
        if (
          existingSession.status === 'requires_input' ||
          existingSession.status === 'canceled'
        ) {
          // Session failed/canceled on Stripe side → Webhook missed. Update DB and allow retry
          await supabase
            .from('companies')
            .update({ identity_verification_status: 'failed' })
            .eq('id', company.id)
        } else if (existingSession.status === 'verified') {
          // Webhook missed but Stripe already verified → sync DB and return completed
          await supabase
            .from('companies')
            .update({ identity_verification_status: 'verified' })
            .eq('id', company.id)
          return NextResponse.json(
            { error: 'Identity verification is already completed' },
            { status: 409 }
          )
        } else {
          return NextResponse.json(
            { error: 'Identity verification is already in progress' },
            { status: 409 }
          )
        }
      } catch {
        // Stripe API error → fail closed
        return NextResponse.json(
          { error: 'Identity verification is already in progress' },
          { status: 409 }
        )
      }
    } else {
      return NextResponse.json(
        { error: 'Identity verification is already in progress' },
        { status: 409 }
      )
    }
  }

  // 5. Prevent re-verification
  if (company.identity_verification_status === 'verified') {
    return NextResponse.json(
      { error: 'Identity verification is already completed' },
      { status: 409 }
    )
  }

  // 6. Create Stripe Identity session
  try {
    const stripe = getStripeClient()

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const session = await stripe.identity.verificationSessions.create({
      type: 'document',
      options: {
        document: {
          allowed_types: ['passport', 'id_card', 'driving_license'],
        },
      },
      metadata: {
        companyId: company.id,
        userId: user.user_id,
      },
      return_url: `${baseUrl}/company`,
    })

    // 7. Update DB: status → pending, save session_id
    const { error: updateError } = await supabase
      .from('companies')
      .update({
        identity_verification_status: 'pending',
        stripe_identity_session_id: session.id,
      })
      .eq('id', company.id)

    if (updateError) {
      console.error('Failed to update company verification status:', updateError)
      return NextResponse.json(
        { error: 'Failed to initiate verification' },
        { status: 500 }
      )
    }

    // 8. Null check for session.url — rollback DB if URL unavailable
    if (!session.url) {
      console.error('Stripe returned session without URL:', { sessionId: session.id })
      await supabase
        .from('companies')
        .update({
          identity_verification_status: 'failed',
          stripe_identity_session_id: null,
        })
        .eq('id', company.id)
      return NextResponse.json(
        { error: 'Verification session URL not available' },
        { status: 502 }
      )
    }

    // 9. Return Stripe hosted UI URL
    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
    })
  } catch (error) {
    console.error('Stripe Identity session creation failed:', error)
    return NextResponse.json(
      { error: 'Failed to create verification session' },
      { status: 500 }
    )
  }
}
