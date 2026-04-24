import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { signJWT, JWT_COOKIE_NAME, cookieOptions } from '@/lib/auth/jwt'
import { createAdminClient } from '@/lib/supabase/admin'
import { generateReferralCode } from '@/lib/companies/referral-code'
import { validateCreateCompanyInput } from '@/lib/companies/validation'
import { companyRowToResponse } from '@/lib/companies/helpers'
import { recordReferral } from '@/lib/companies/referral-service'
import { ATTRIBUTION_COOKIE_NAME } from '@/lib/attribution/constants'
import { linkSignupAttribution } from '@/lib/attribution/registration-link'

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. Phone verified check
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 3. Already has company check
  if (user.company_id) {
    return NextResponse.json(
      { error: 'Already belongs to a company' },
      { status: 409 }
    )
  }

  // 4. Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateCreateCompanyInput(body)
  if ('error' in validated) {
    return NextResponse.json(validated, { status: 400 })
  }

  // 5. Referral code generation + RPC call (with retry for uniqueness)
  const supabase = createAdminClient()
  let companyData = null

  for (let attempt = 0; attempt < 3; attempt++) {
    const referralCode = generateReferralCode()
    const { data, error } = await supabase.rpc('create_company_and_assign_admin', {
      p_name: validated.name,
      p_address: validated.address,
      p_contact_info: validated.contactInfo,
      p_postal_code: validated.postalCode,
      p_prefecture: validated.prefecture,
      p_city: validated.city,
      p_street_address: validated.streetAddress,
      p_building: validated.building,
      p_contact_phone: validated.contactPhone,
      p_contact_email: validated.contactEmail,
      p_contact_person: validated.contactPerson,
      p_contact_notes: validated.contactNotes,
      p_construction_license_number: validated.constructionLicenseNumber,
      p_strengths: validated.strengths,
      p_specialties: validated.specialties,
      p_referral_code: referralCode,
      p_user_id: user.user_id,
    })

    if (!error) {
      companyData = Array.isArray(data) ? data[0] : data
      if (!companyData) {
        console.error('RPC returned null data without error', {
          userId: user.user_id,
        })
        return NextResponse.json(
          { error: 'Failed to create company' },
          { status: 500 }
        )
      }
      break
    }

    // Map RPC "already belongs" to 409 (race condition failsafe)
    if (error.message?.includes('already belongs to a company')) {
      return NextResponse.json(
        { error: 'Already belongs to a company' },
        { status: 409 }
      )
    }

    // Only retry on unique constraint violation (referral_code collision)
    if (
      !error.message?.includes('unique') &&
      !error.message?.includes('duplicate')
    ) {
      console.error('Company creation failed:', error.message, {
        userId: user.user_id,
      })
      return NextResponse.json(
        { error: 'Failed to create company' },
        { status: 500 }
      )
    }
  }

  if (!companyData) {
    return NextResponse.json(
      { error: 'Failed to generate unique referral code' },
      { status: 500 }
    )
  }

  // 6. Record referral if referralCode was provided (await, silent on failure)
  if (validated.referralCode) {
    await recordReferral(validated.referralCode, companyData.id)
  }

  // 7. Reissue JWT with new company_id and role
  const newToken = await signJWT({
    user_id: user.user_id,
    company_id: companyData.id,
    auth_provider: user.auth_provider,
    line_user_id: user.line_user_id,
    role: 'admin',
    phone_verified: user.phone_verified,
    phone_verified_at: user.phone_verified_at,
  })

  // 8. Response
  const response = NextResponse.json(
    { company: companyRowToResponse(companyData) },
    { status: 201 }
  )
  response.cookies.set(JWT_COOKIE_NAME, newToken, cookieOptions)

  let attributionLinkResult
  try {
    attributionLinkResult = await linkSignupAttribution({
      cookieStore: request.cookies,
      userId: user.user_id,
    })
  } catch (error) {
    attributionLinkResult = {
      status: 'error' as const,
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: error,
    }
  }

  if (attributionLinkResult.shouldClearCookie) {
    response.cookies.delete(ATTRIBUTION_COOKIE_NAME)
  }

  if (attributionLinkResult.status === 'error') {
    console.error('Signup attribution link failed after company creation', {
      userId: user.user_id,
      companyId: companyData.id,
      error: attributionLinkResult.errorForLog,
    })
  }

  return response
}
