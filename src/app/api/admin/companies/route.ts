import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getAdminCompaniesList } from '@/lib/admin/companies/list'
import { adminCompanyListQuerySchema } from '@/lib/validations/admin'
import { parseQuery } from '@/lib/validations/common'

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedQuery = parseQuery(request.nextUrl.searchParams, adminCompanyListQuerySchema)
  if (!parsedQuery.success) {
    return NextResponse.json({ error: parsedQuery.error }, { status: 400 })
  }

  const { status, search, cursor, limit } = parsedQuery.data

  try {
    const { companies, nextCursor } = await getAdminCompaniesList({ status, search, cursor, limit })
    return NextResponse.json({ companies, nextCursor })
  } catch (error) {
    console.error('Admin company list failed:', error)
    return NextResponse.json({ error: 'Failed to fetch companies' }, { status: 500 })
  }
}
