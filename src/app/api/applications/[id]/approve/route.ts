import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { companyContactDisclosureToResponse } from '@/lib/applications/helpers'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id: applicationId } = await params

  if (!isValidPrefixedId(applicationId, 'apl')) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Call RPC function (atomic transaction)
  // Cast needed: approve_application is added via migration but not yet in generated DB types
  const { data: result, error } = await (supabase.rpc as CallableFunction)(
    'approve_application',
    {
      p_application_id: applicationId,
      p_approver_company_id: user.company_id,
    }
  ) as { data: unknown; error: { message?: string } | null }

  if (error) {
    const msg = error.message ?? ''
    if (msg.includes('not found') || msg.includes('not pending')) {
      return NextResponse.json(
        { error: 'Application not found or already processed' },
        { status: 404 }
      )
    }
    if (msg.includes('Not authorized')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    console.error('Approve application failed:', error)
    return NextResponse.json({ error: 'Failed to approve application' }, { status: 500 })
  }

  const rpcResult = result as {
    application_id: string
    chat_room_id: string
    posting_company_id: string
    applicant_company_id: string
  }

  // Fetch both companies' contact info
  const { data: companiesData } = await supabase
    .from('companies')
    .select('id, name, contact_info, contact_phone, contact_email, contact_person, contact_notes')
    .in('id', [rpcResult.posting_company_id, rpcResult.applicant_company_id])
  const companies = ((companiesData ?? []) as unknown) as Record<string, unknown>[]

  const companyMap = new Map(
    (companies ?? []).map((c: Record<string, unknown>) => [c.id as string, c])
  )

  const postingCompany = companyMap.get(rpcResult.posting_company_id)
  const applicantCompany = companyMap.get(rpcResult.applicant_company_id)

  return NextResponse.json({
    application: {
      id: applicationId,
      status: 'approved',
    },
    chatRoom: {
      id: rpcResult.chat_room_id,
    },
    contactInfo: {
      postingCompany: postingCompany
        ? companyContactDisclosureToResponse(postingCompany, true)
        : null,
      applicantCompany: applicantCompany
        ? companyContactDisclosureToResponse(applicantCompany, true)
        : null,
    },
  })
}
