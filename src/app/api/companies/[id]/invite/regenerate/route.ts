import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { generateReferralCode } from '@/lib/companies/referral-code'
import {
  requireCompanyAdminFromDb,
  ForbiddenError,
} from '@/lib/companies/members'
import { isValidPrefixedId } from '@/lib/id'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params
  if (!isValidPrefixedId(id)) {
    return NextResponse.json({ error: 'Invalid company ID' }, { status: 400 })
  }

  // DB-based admin verification
  try {
    await requireCompanyAdminFromDb(user, id)
  } catch (e) {
    if (e instanceof ForbiddenError) {
      return NextResponse.json({ error: e.message }, { status: 403 })
    }
    throw e
  }

  // Generate new referral code with retry for UNIQUE constraint
  const supabase = createAdminClient()
  let newCode: string | null = null

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateReferralCode()
    const { error } = await supabase
      .from('companies')
      .update({ referral_code: code })
      .eq('id', id)

    if (!error) {
      newCode = code
      break
    }

    if (
      !error.message?.includes('unique') &&
      !error.message?.includes('duplicate')
    ) {
      console.error('Referral code regeneration failed:', error.message)
      return NextResponse.json(
        { error: 'Failed to regenerate invite code' },
        { status: 500 }
      )
    }
  }

  if (!newCode) {
    return NextResponse.json(
      { error: 'Failed to generate unique invite code' },
      { status: 500 }
    )
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) {
    console.error('NEXT_PUBLIC_APP_URL is not set')
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
  }

  return NextResponse.json({
    inviteCode: newCode,
    inviteUrl: `${appUrl}/auth/register?invite=${newCode}`,
  })
}
