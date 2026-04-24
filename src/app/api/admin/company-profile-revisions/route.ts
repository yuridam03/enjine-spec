import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getAdminCompanyProfileRevisionsList } from '@/lib/admin/company-profile-revisions/data'
import {
  COMPANY_PROFILE_REVISION_STATUSES,
  type CompanyProfileRevisionStatus,
} from '@/lib/companies/profile-revisions'

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const searchParams = request.nextUrl.searchParams
  const statusParam = searchParams.get('status') ?? 'pending_review'
  const status = COMPANY_PROFILE_REVISION_STATUSES.includes(
    statusParam as CompanyProfileRevisionStatus,
  )
    ? (statusParam as CompanyProfileRevisionStatus)
    : 'pending_review'

  const search = searchParams.get('search')
  const cursor = searchParams.get('cursor')
  const limitParam = searchParams.get('limit')
  const limit = limitParam ? Number(limitParam) : undefined

  try {
    const { revisions, nextCursor } = await getAdminCompanyProfileRevisionsList({
      status,
      search,
      cursor,
      limit,
    })

    return NextResponse.json({ revisions, nextCursor })
  } catch (error) {
    console.error('Admin company profile revisions list failed:', error)
    return NextResponse.json(
      { error: '会社情報修正一覧の取得に失敗しました' },
      { status: 500 },
    )
  }
}
