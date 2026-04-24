import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { getCompanyBadges } from '@/lib/badges/service'

// ── GET /api/companies/[id]/badges ───────────────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params
  const badges = await getCompanyBadges(id)

  // Non-owner access: only expose verified/expired badges (public profile data)
  const isOwner = user.company_id === id
  const visibleBadges = isOwner
    ? badges
    : badges.filter(b => b.status === 'verified' || b.status === 'expired')

  return NextResponse.json({ badges: visibleBadges })
}
