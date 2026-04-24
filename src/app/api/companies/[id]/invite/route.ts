import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  requireCompanyAdminFromDb,
  ForbiddenError,
} from '@/lib/companies/members'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  // Fetch referral_code
  const supabase = createAdminClient()
  const { data: company, error } = await supabase
    .from('companies')
    .select('referral_code')
    .eq('id', id)
    .single()

  if (error || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) {
    console.error('NEXT_PUBLIC_APP_URL is not set')
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
  }

  return NextResponse.json({
    inviteCode: company.referral_code,
    inviteUrl: `${appUrl}/auth/register?invite=${company.referral_code}`,
  })
}
