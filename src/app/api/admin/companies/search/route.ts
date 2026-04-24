import { NextRequest, NextResponse } from 'next/server'

import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { searchAdminCompanies } from '@/lib/admin/companies/search'
import { adminCompanySearchQuerySchema } from '@/lib/validations/admin'
import { parseQuery } from '@/lib/validations/common'

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedQuery = parseQuery(request.nextUrl.searchParams, adminCompanySearchQuerySchema)
  if (!parsedQuery.success) {
    return NextResponse.json({ error: parsedQuery.error }, { status: 400 })
  }

  try {
    const companies = await searchAdminCompanies(parsedQuery.data)
    return NextResponse.json({ companies })
  } catch (error) {
    console.error('Admin company search failed:', error)
    return NextResponse.json({ error: 'Failed to search companies' }, { status: 500 })
  }
}
