import { NextResponse } from 'next/server'
import { getCurrentUser, JWT_COOKIE_NAME, cookieOptions } from '@/lib/auth/session'
import { signJWT } from '@/lib/auth/jwt'
import { checkRateLimit } from '@/lib/auth/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { safeCompareCodeHash } from '@/lib/auth/phone'
import { isSmsVerificationBypassEnabled } from '@/lib/auth/sms-config'

function isVerificationCodeMatch(inputCode: string, storedCode: string): boolean {
  if (isSmsVerificationBypassEnabled()) {
    return /^\d{6}$/.test(inputCode)
  }

  if (process.env.E2E_TEST === 'true' && /^\d{6}$/.test(storedCode)) {
    return inputCode === storedCode
  }

  return safeCompareCodeHash(inputCode, storedCode)
}

export async function POST(request: Request) {
  try {
    // Rate limit by IP
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    if (!checkRateLimit(`sms-verify:ip:${ip}`, 5, 600000)) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait.' },
        { status: 429 }
      )
    }

    // Authenticate
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Parse body
    const body = await request.json().catch(() => null)
    const code = body?.code

    // Early format validation: must be exactly 6 digits
    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: 'Invalid code format. Please enter a 6-digit code.' },
        { status: 400 }
      )
    }

    const admin = createAdminClient()

    // Get user's phone_number from DB
    const { data: userData, error: userError } = await admin
      .from('users')
      .select('phone_number')
      .eq('id', user.user_id)
      .single()

    if (userError) {
      console.error('Failed to fetch user:', userError.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    const phoneNumber = userData?.phone_number
    if (!phoneNumber) {
      return NextResponse.json(
        {
          error: 'Phone number not set. Please request a verification code first.'
        },
        { status: 400 }
      )
    }

    // Rate limit by phone number
    if (!checkRateLimit(`sms-verify:phone:${phoneNumber}`, 5, 600000)) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait.' },
        { status: 429 }
      )
    }

    // Find valid verification code
    const { data: codeRecord, error: codeError } = await admin
      .from('sms_verification_codes')
      .select('id, code, expires_at, verified')
      .eq('phone_number', phoneNumber)
      .eq('verified', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (codeError) {
      console.error('Failed to fetch verification code:', codeError.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    if (!codeRecord) {
      return NextResponse.json(
        {
          error: 'No valid verification code found. Please request a new one.'
        },
        { status: 400 }
      )
    }

    // Timing-safe hash comparison
    if (!isVerificationCodeMatch(code, codeRecord.code)) {
      return NextResponse.json({ error: 'Invalid verification code.' }, { status: 400 })
    }

    // Mark code as verified
    const { error: markError } = await admin
      .from('sms_verification_codes')
      .update({ verified: true })
      .eq('id', codeRecord.id)

    if (markError) {
      console.error('Failed to mark code as verified:', markError.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    // Update user phone_verified = true + phone_verified_at
    const now = new Date().toISOString()
    const { error: verifyError } = await admin
      .from('users')
      .update({
        phone_verified: true,
        phone_verified_at: now,
        updated_at: now
      })
      .eq('id', user.user_id)

    if (verifyError) {
      console.error('Failed to update user phone_verified:', verifyError.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    // Re-issue JWT with phone_verified = true
    const phoneVerifiedAt = Date.now()
    const token = await signJWT({
      user_id: user.user_id,
      company_id: user.company_id,
      auth_provider: user.auth_provider,
      line_user_id: user.line_user_id,
      role: user.role,
      phone_verified: true,
      phone_verified_at: phoneVerifiedAt
    })

    const response = NextResponse.json({ success: true })
    response.cookies.set(JWT_COOKIE_NAME, token, cookieOptions)
    return response
  } catch (error) {
    console.error('SMS verify error:', error instanceof Error ? error.message : 'Unknown error')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
