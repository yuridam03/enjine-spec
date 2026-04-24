import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { companyRowToResponse } from '@/lib/companies/helpers'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'cmp'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const supabase = createAdminClient()
  const { data: company, error } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !company) {
    if (error && !error.message?.includes('no rows') && !error.message?.includes('not found')) {
      console.error('Admin company detail fetch failed:', error.message)
      return NextResponse.json({ error: 'Failed to fetch company' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const responseCompany = companyRowToResponse(company as Parameters<typeof companyRowToResponse>[0])

  let mergedTarget: { id: string; name: string } | null = null
  if (responseCompany.mergedIntoCompanyId) {
    const { data: targetCompany } = await supabase
      .from('companies')
      .select('id, name')
      .eq('id', responseCompany.mergedIntoCompanyId)
      .single()

    if (targetCompany) {
      mergedTarget = { id: targetCompany.id, name: targetCompany.name }
    }
  }

  return NextResponse.json({
    company: responseCompany,
    mergedTarget,
  })
}
