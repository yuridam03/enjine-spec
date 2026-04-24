import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth/session'
import { requireCompanyAdminFromDb, ForbiddenError } from '@/lib/companies/members'
import { getReferralList } from '@/lib/companies/referral-service'
import { parseRouteParams, prefixedIdSchema } from '@/lib/validations/common'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(
    await params,
    z.object({ id: prefixedIdSchema('id', 'cmp') })
  )
  if (!parsedParams.success) {
    return NextResponse.json({ error: parsedParams.error }, { status: 400 })
  }

  const { id } = parsedParams.data

  try {
    await requireCompanyAdminFromDb(user, id)
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: 'Admin role required' }, { status: 403 })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }

  try {
    const referrals = await getReferralList(id)
    return NextResponse.json({ referrals })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch referrals' }, { status: 500 })
  }
}
