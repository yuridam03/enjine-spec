import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getAdminCompanyProfileRevisionDetail } from '@/lib/admin/company-profile-revisions/data'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'cpr'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Revision not found' }, { status: 404 })
  }

  try {
    const detail = await getAdminCompanyProfileRevisionDetail(parsedParams.data.id)
    if (!detail) {
      return NextResponse.json({ error: 'Revision not found' }, { status: 404 })
    }

    return NextResponse.json({ revision: detail })
  } catch (error) {
    console.error('Admin company profile revision detail failed:', error)
    return NextResponse.json(
      { error: '会社情報修正詳細の取得に失敗しました' },
      { status: 500 },
    )
  }
}
