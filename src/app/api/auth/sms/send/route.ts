import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { checkRateLimit } from '@/lib/auth/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  normalizePhoneNumber,
  isValidJapanesePhoneNumber,
  generateVerificationCode,
  hashVerificationCode
} from '@/lib/auth/phone'
import { getSmsBypassCode, isSmsVerificationBypassEnabled } from '@/lib/auth/sms-config'
import { sendSmsWithRetry } from '@/lib/auth/sms'

export async function POST(request: Request) {
  try {
    const isE2ETest = process.env.E2E_TEST === 'true'
    const isSmsBypass = isSmsVerificationBypassEnabled()

    // Rate limit by IP
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    if (!checkRateLimit(`sms:ip:${ip}`, 5, 600000)) {
      return NextResponse.json(
        {
          error: 'Too many requests. Please wait before requesting another code.'
        },
        { status: 429 }
      )
    }

    // Authenticate
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const admin = createAdminClient()

    // Check DB state instead of trusting JWT alone. This keeps resend working for
    // sessions that still carry a stale phone_verified=true token after a phone change.
    const { data: dbUser, error: dbErr } = await admin
      .from('users')
      .select('phone_number, phone_verified')
      .eq('id', user.user_id)
      .single()

    if (dbErr) {
      console.error('Failed to fetch user for SMS send:', dbErr.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    if (dbUser?.phone_verified) {
      return NextResponse.json({ error: 'Phone already verified' }, { status: 400 })
    }

    let e164: string
    let isResend = false

    if (dbUser?.phone_number) {
      // User already has a phone number → resend to existing number only
      // Body phoneNumber is ignored for security (prevents sending SMS to arbitrary numbers)
      e164 = dbUser.phone_number
      isResend = true
    } else {
      // No phone number in DB → initial registration: accept from body
      const body = await request.json().catch(() => null)
      const rawPhone = body?.phoneNumber

      if (!rawPhone || typeof rawPhone !== 'string') {
        return NextResponse.json(
          {
            error: 'Invalid phone number format. Please enter a valid Japanese mobile number.'
          },
          { status: 400 }
        )
      }

      // Normalize & validate
      try {
        e164 = normalizePhoneNumber(rawPhone)
      } catch {
        return NextResponse.json(
          {
            error: 'Invalid phone number format. Please enter a valid Japanese mobile number.'
          },
          { status: 400 }
        )
      }

      if (!isValidJapanesePhoneNumber(e164)) {
        return NextResponse.json(
          {
            error: 'Invalid phone number format. Please enter a valid Japanese mobile number.'
          },
          { status: 400 }
        )
      }
    }

    // Rate limit by phone number
    if (!checkRateLimit(`sms:phone:${e164}`, 3, 600000)) {
      return NextResponse.json(
        {
          error: 'Too many requests. Please wait before requesting another code.'
        },
        { status: 429 }
      )
    }

    // For initial registration (not resend), do duplicate check and save phone
    if (!isResend) {
      // Duplicate check: find any other user with the same phone number
      const { data: existingUser, error: dupError } = await admin
        .from('users')
        .select('id, phone_verified')
        .eq('phone_number', e164)
        .neq('id', user.user_id)
        .limit(1)
        .maybeSingle()

      if (dupError) {
        console.error('Duplicate check failed:', dupError.message, `phone: ****${e164.slice(-4)}`)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
      }

      if (existingUser) {
        if (existingUser.phone_verified) {
          return NextResponse.json(
            { error: 'This phone number is already registered to another account.' },
            { status: 409 }
          )
        }
        // Clear abandoned provisional phone_number
        await admin
          .from('users')
          .update({ phone_number: null, updated_at: new Date().toISOString() })
          .eq('id', existingUser.id)
      }

      // Save phone number to user record (provisional)
      const { error: updateError } = await admin
        .from('users')
        .update({
          phone_number: e164,
          updated_at: new Date().toISOString()
        })
        .eq('id', user.user_id)
        .single()

      if (updateError) {
        if (updateError.code === '23505') {
          return NextResponse.json(
            { error: 'This phone number is already registered to another account.' },
            { status: 409 }
          )
        }
        console.error(
          'Failed to update user phone:',
          updateError.message,
          `phone: ****${e164.slice(-4)}`
        )
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
      }
    }

    // Generate code
    const code = isSmsBypass ? getSmsBypassCode() : generateVerificationCode()
    const hashedCode = hashVerificationCode(code)
    const storedCode = isE2ETest || isSmsBypass ? code : hashedCode

    // Delete existing unverified codes for this phone
    await admin
      .from('sms_verification_codes')
      .delete()
      .eq('phone_number', e164)
      .eq('verified', false)

    // Insert new code
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
    const { data: codeRecord, error: insertError } = await admin
      .from('sms_verification_codes')
      .insert({
        phone_number: e164,
        code: storedCode,
        expires_at: expiresAt
      })
      .select('id')
      .single()

    if (insertError || !codeRecord) {
      console.error(
        'Failed to insert verification code:',
        insertError?.message,
        `phone: ****${e164.slice(-4)}`
      )
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    if (isE2ETest || isSmsBypass) {
      return NextResponse.json({ message: 'Verification code sent' })
    }

    // Send SMS
    try {
      await sendSmsWithRetry(e164, code)
    } catch (smsError) {
      // Compensation: delete the code record since SMS failed
      await admin.from('sms_verification_codes').delete().eq('id', codeRecord.id)

      const smsStatus =
        (smsError as { status?: number })?.status ??
        (smsError as { statusCode?: number })?.statusCode ??
        (smsError as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
      const isClientError = smsStatus && smsStatus >= 400 && smsStatus < 500

      console.error(
        'Failed to send SMS:',
        smsError instanceof Error ? smsError.message : 'Unknown error',
        `phone: ****${e164.slice(-4)}`
      )

      if (isClientError) {
        return NextResponse.json(
          {
            error: 'Unable to send SMS to this number. Please check and try again.'
          },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { error: 'SMS service temporarily unavailable. Please try again later.' },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: 'Verification code sent' })
  } catch (error) {
    console.error('SMS send error:', error instanceof Error ? error.message : 'Unknown error')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
