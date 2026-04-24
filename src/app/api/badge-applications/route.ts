import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { createBadgeApplication } from '@/lib/badges/service'
import { uploadBadgeDocuments, deleteBadgeDocuments } from '@/lib/badges/document-service'
import { badgeApplicationRowToResponse } from '@/lib/badges/helpers'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import type { NewBadgeType } from '@/types/domain'
import type { Json } from '@/types/database'

// corporate is excluded: must use /api/badge-applications/corporate (NTA verification)
const VALID_BADGE_TYPES: NewBadgeType[] = [
  'construction_license',
  'insurance',
  'ccus',
  'greensite',
]

// ── POST /api/badge-applications ─────────────────────────────────────────

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. Auth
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
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin role required' }, { status: 403 })
  }

  // 2. Company active check
  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company registration required' },
      { status: 403 },
    )
  }

  // 3. Parse multipart/form-data
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  // 4. Validate badgeType
  const badgeType = formData.get('badgeType') as string | null
  if (!badgeType || !VALID_BADGE_TYPES.includes(badgeType as NewBadgeType)) {
    return NextResponse.json(
      { error: `Invalid badgeType. Must be one of: ${VALID_BADGE_TYPES.join(', ')}` },
      { status: 400 },
    )
  }

  // 5. Parse formData JSON
  let badgeFormData: Record<string, unknown> = {}
  const formDataJson = formData.get('formData') as string | null
  if (formDataJson) {
    try {
      badgeFormData = JSON.parse(formDataJson)
    } catch {
      return NextResponse.json({ error: 'Invalid formData JSON' }, { status: 400 })
    }
  }

  // 6. Collect files
  const files: File[] = []
  const entries = formData.getAll('documents')
  for (const entry of entries) {
    if (entry instanceof File && entry.size > 0) {
      files.push(entry)
    }
  }

  // 7. Generate application ID for file paths
  const applicationId = generatePrefixedId(ID_PREFIXES.badgeApplication)

  // 8. Upload documents
  let documentUrls: string[] = []
  if (files.length > 0) {
    try {
      documentUrls = await uploadBadgeDocuments(applicationId, files)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'File upload failed'
      return NextResponse.json({ error: message }, { status: 400 })
    }
  }

  // 9. Create application
  try {
    const application = await createBadgeApplication({
      applicationId,
      companyId: user.company_id,
      badgeType: badgeType as NewBadgeType,
      applicantUserId: user.user_id,
      formData: badgeFormData as Record<string, Json>,
      documentUrls,
    })

    return NextResponse.json(
      { application: badgeApplicationRowToResponse(application) },
      { status: 201 },
    )
  } catch (err) {
    // Cleanup uploaded documents on failure
    if (documentUrls.length > 0) {
      deleteBadgeDocuments(documentUrls).catch(() => {})
    }
    const message = err instanceof Error ? err.message : 'Failed to create application'
    if (message.includes('Active application already exists')) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    console.error('Badge application creation failed:', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// ── GET /api/badge-applications ──────────────────────────────────────────

export async function GET(request: NextRequest) {
  // 1. Auth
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

  // 2. Query params
  const { searchParams } = new URL(request.url)
  const badgeType = searchParams.get('badgeType')
  const status = searchParams.get('status')

  // 3. Fetch applications
  const supabase = createAdminClient()
  let query = supabase
    .from('badge_applications')
    .select('*')
    .eq('company_id', user.company_id)
    .order('created_at', { ascending: false })

  if (badgeType) {
    query = query.eq('badge_type', badgeType)
  }
  if (status) {
    query = query.eq('status', status)
  }

  const { data: applications, error } = await query

  if (error) {
    console.error('Failed to fetch badge applications:', error)
    return NextResponse.json({ error: 'Failed to fetch applications' }, { status: 500 })
  }

  return NextResponse.json({
    applications: (applications ?? []).map(badgeApplicationRowToResponse),
  })
}
