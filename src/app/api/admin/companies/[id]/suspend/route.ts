import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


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

  // Fetch current company
  const { data: company, error: fetchError } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !company) {
    if (fetchError && !fetchError.message?.includes('no rows') && !fetchError.message?.includes('not found')) {
      console.error('Admin company fetch failed:', fetchError.message)
      return NextResponse.json({ error: 'Failed to fetch company' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  if (company.status === 'suspended') {
    return NextResponse.json(
      { error: 'Company is already suspended' },
      { status: 400 }
    )
  }

  // Update with optimistic lock
  const { data: updated, error: updateError } = await supabase
    .from('companies')
    .update({ status: 'suspended', updated_at: new Date().toISOString() })
    .eq('id', id)
    .neq('status', 'suspended')
    .select()
    .single()

  if (updateError) {
    console.error('Admin company suspend update failed:', updateError.message)
    return NextResponse.json({ error: 'Failed to update company' }, { status: 500 })
  }
  if (!updated) {
    return NextResponse.json(
      { error: 'Company is already suspended' },
      { status: 400 }
    )
  }

  return NextResponse.json({
    company: { id: updated.id, name: updated.name, status: updated.status },
  })
}
