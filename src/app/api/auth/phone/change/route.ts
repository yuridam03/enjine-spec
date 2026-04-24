import { NextResponse } from 'next/server'
import { getCurrentUser, JWT_COOKIE_NAME, cookieOptions } from '@/lib/auth/session'
import { signJWT } from '@/lib/auth/jwt'
import { checkRateLimit } from '@/lib/auth/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  validatePhoneNumber,
  maskPhoneNumber,
  generateVerificationCode,
  hashVerificationCode,
} from '@/lib/auth/phone'
import { sendSmsWithRetry } from '@/lib/auth/sms'

export async function POST(request: Request) {
  try {
    const isE2ETest = process.env.E2E_TEST === 'true'

    // Rate limit by IP + user ID (3 per hour)
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    if (!checkRateLimit(`phone-change:ip:${ip}`, 3, 3600000)) {
      return NextResponse.json(
        { error: 'rate_limit_exceeded' },
        { status: 429 },
      )
    }

    // Authenticate
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }

    // Rate limit by user ID
    if (!checkRateLimit(`phone-change:user:${user.user_id}`, 3, 3600000)) {
      return NextResponse.json(
        { error: 'rate_limit_exceeded' },
        { status: 429 },
      )
    }

    // Parse body
    const body = await request.json().catch(() => null)
    const rawPhone = body?.newPhoneNumber
    if (!rawPhone || typeof rawPhone !== 'string') {
      return NextResponse.json(
        { error: 'invalid_phone_format' },
        { status: 400 },
      )
    }

    // Validate phone number
    const validation = validatePhoneNumber(rawPhone)
    if (!validation.valid || !validation.normalized) {
      return NextResponse.json(
        { error: 'invalid_phone_format' },
        { status: 400 },
      )
    }
    const newE164 = validation.normalized

    const admin = createAdminClient()

    // Get current user info from DB
    const { data: currentUser, error: fetchError } = await admin
      .from('users')
      .select('phone_number, phone_verified, phone_verified_at')
      .eq('id', user.user_id)
      .single()

    if (fetchError || !currentUser) {
      console.error('Failed to fetch user:', fetchError?.message)
      return NextResponse.json(
        { error: 'internal_error' },
        { status: 500 },
      )
    }

    // Same number check: no-op
    if (currentUser.phone_number === newE164) {
      return NextResponse.json({
        success: true,
        noChange: true,
        maskedPhone: maskPhoneNumber(newE164),
      })
    }

    // Duplicate check
    const { data: existingUser, error: dupError } = await admin
      .from('users')
      .select('id')
      .eq('phone_number', newE164)
      .neq('id', user.user_id)
      .limit(1)
      .maybeSingle()

    if (dupError) {
      console.error('Duplicate check failed:', dupError.message)
      return NextResponse.json(
        { error: 'internal_error' },
        { status: 500 },
      )
    }

    if (existingUser) {
      return NextResponse.json(
        { error: 'phone_already_registered' },
        { status: 409 },
      )
    }

    // Save old values for compensation rollback
    const oldPhoneNumber = currentUser.phone_number
    const oldPhoneVerified = currentUser.phone_verified
    const oldPhoneVerifiedAt = currentUser.phone_verified_at

    // Update user: new phone, verified=false
    const { error: updateError } = await admin
      .from('users')
      .update({
        phone_number: newE164,
        phone_verified: false,
        phone_verified_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.user_id)
      .single()

    if (updateError) {
      if (updateError.code === '23505') {
        return NextResponse.json(
          { error: 'phone_already_registered' },
          { status: 409 },
        )
      }
      console.error('Failed to update user phone:', updateError.message)
      return NextResponse.json(
        { error: 'internal_error' },
        { status: 500 },
      )
    }

    // Generate verification code
    const code = generateVerificationCode()
    const hashedCode = hashVerificationCode(code)
    const storedCode = isE2ETest ? code : hashedCode

    // Delete existing unverified codes for new phone
    await admin
      .from('sms_verification_codes')
      .delete()
      .eq('phone_number', newE164)
      .eq('verified', false)

    // Insert new code
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
    const { data: codeRecord, error: insertError } = await admin
      .from('sms_verification_codes')
      .insert({
        phone_number: newE164,
        code: storedCode,
        expires_at: expiresAt,
      })
      .select('id')
      .single()

    if (insertError || !codeRecord) {
      // Compensation: rollback phone number
      await compensationRollback(admin, user.user_id, oldPhoneNumber, oldPhoneVerified, oldPhoneVerifiedAt)
      console.error('Failed to insert verification code:', insertError?.message)
      return NextResponse.json(
        { error: 'internal_error' },
        { status: 500 },
      )
    }

    if (!isE2ETest) {
      try {
        await sendSmsWithRetry(newE164, code)
      } catch (smsError) {
        // Compensation: delete code record + rollback user
        await admin
          .from('sms_verification_codes')
          .delete()
          .eq('id', codeRecord.id)

        await compensationRollback(
          admin,
          user.user_id,
          oldPhoneNumber,
          oldPhoneVerified,
          oldPhoneVerifiedAt
        )

        console.error(
          'Failed to send SMS for phone change:',
          smsError instanceof Error ? smsError.message : 'Unknown error',
        )
        return NextResponse.json(
          { error: 'internal_error' },
          { status: 500 },
        )
      }
    }

    // Re-issue JWT with phone_verified=false
    const token = await signJWT({
      user_id: user.user_id,
      company_id: user.company_id,
      auth_provider: user.auth_provider,
      line_user_id: user.line_user_id,
      role: user.role,
      phone_verified: false,
      phone_verified_at: null,
    })

    const response = NextResponse.json({
      success: true,
      maskedPhone: maskPhoneNumber(newE164),
    })
    response.cookies.set(JWT_COOKIE_NAME, token, cookieOptions)
    return response
  } catch (error) {
    console.error(
      'Phone change error:',
      error instanceof Error ? error.message : 'Unknown error',
    )
    return NextResponse.json(
      { error: 'internal_error' },
      { status: 500 },
    )
  }
}

async function compensationRollback(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  oldPhoneNumber: string | null,
  oldPhoneVerified: boolean,
  oldPhoneVerifiedAt: string | null,
) {
  try {
    await admin
      .from('users')
      .update({
        phone_number: oldPhoneNumber,
        phone_verified: oldPhoneVerified,
        phone_verified_at: oldPhoneVerifiedAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
  } catch (rollbackError) {
    console.error(
      'CRITICAL: Compensation rollback failed:',
      rollbackError instanceof Error ? rollbackError.message : 'Unknown error',
      `userId: ${userId}`,
    )
  }
}
