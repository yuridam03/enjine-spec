import { NextRequest, NextResponse } from 'next/server'

import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { adminCompanyMergeBodySchema, adminRouteIdSchema } from '@/lib/validations/admin'
import { parseJsonBody, parseRouteParams } from '@/lib/validations/common'

type MergeCompaniesRpcRow = {
  audit_id: string
  source_company_id: string
  target_company_id: string
  target_company_name: string
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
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

  const parsedBody = await parseJsonBody(request, adminCompanyMergeBodySchema)
  if (!parsedBody.success) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 })
  }

  const sourceCompanyId = parsedParams.data.id
  const { targetCompanyId, reason, confirmationText } = parsedBody.data

  if (confirmationText !== 'MERGE') {
    return NextResponse.json({ error: 'confirmationText must be MERGE' }, { status: 400 })
  }

  if (sourceCompanyId === targetCompanyId) {
    return NextResponse.json(
      { error: 'Source and target companies must differ' },
      { status: 400 },
    )
  }

  const supabase = createAdminClient()
  const { data, error } = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: MergeCompaniesRpcRow[] | null; error: { message?: string } | null }>
  }).rpc('merge_companies', {
    p_source_company_id: sourceCompanyId,
    p_target_company_id: targetCompanyId,
    p_actor_admin_id: admin.admin_id,
    p_reason: reason,
  })

  if (error) {
    const message = error.message ?? 'company_merge_failed'

    if (
      message.includes('company_merge_same_company') ||
      message.includes('company_merge_invalid_pair') ||
      message.includes('company_merge_reason_required') ||
      message.includes('company_merge_target_not_active')
    ) {
      return NextResponse.json({ error: 'Invalid company merge request' }, { status: 400 })
    }

    if (message.includes('company_merge_pending_revision')) {
      return NextResponse.json(
        { error: 'Pending company profile revision blocks merge' },
        { status: 409 },
      )
    }

    if (
      message.includes('company_merge_source_not_found') ||
      message.includes('company_merge_target_not_found')
    ) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 })
    }

    if (
      message.includes('company_merge_source_already_merged') ||
      message.includes('company_merge_target_already_merged')
    ) {
      return NextResponse.json({ error: 'Company merge conflict' }, { status: 409 })
    }

    console.error('Admin company merge failed:', message)
    return NextResponse.json({ error: 'Failed to merge company' }, { status: 500 })
  }

  const merged = Array.isArray(data) ? data[0] : null
  if (!merged) {
    return NextResponse.json({ error: 'Failed to merge company' }, { status: 500 })
  }

  return NextResponse.json({
    merge: {
      auditId: merged.audit_id,
      sourceCompanyId: merged.source_company_id,
      targetCompanyId: merged.target_company_id,
      targetCompanyName: merged.target_company_name,
    },
  })
}
