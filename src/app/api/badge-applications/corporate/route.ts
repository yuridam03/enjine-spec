import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateCorporateNumber } from '@/lib/nta/validation'
import { lookupCorporateNumber } from '@/lib/nta/client'
import { matchCorporateInfo } from '@/lib/nta/matching'
import { onBadgeApproved } from '@/lib/badges/billing-hooks'
import { getCompanyBadgeSummary } from '@/lib/badges/service'
import type { Json } from '@/types/database'

// Closed corporation process codes (NTA API)
const CLOSED_PROCESS_CODES = ['21', '22', '71', '72']

// ── POST /api/badge-applications/corporate ────────────────────────────────

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. Auth + permission checks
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
    .select('status, name, address')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company registration required' },
      { status: 403 },
    )
  }

  // 3. Parse body
  let body: { corporateNumber?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const corporateNumber = body.corporateNumber?.trim() ?? ''

  // 4. Validate corporate number (13 digits + check digit)
  const validation = validateCorporateNumber(corporateNumber)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 })
  }

  // 5. Check for active (submitted/under_review) application
  const { data: activeApp } = await supabase
    .from('badge_applications')
    .select('id')
    .eq('company_id', user.company_id)
    .eq('badge_type', 'corporate')
    .in('status', ['submitted', 'under_review'])
    .single()

  if (activeApp) {
    return NextResponse.json(
      { error: '法人確認バッジの申請が既に進行中です' },
      { status: 409 },
    )
  }

  // 6. Check if already verified
  const { data: existingBadge } = await supabase
    .from('company_badges')
    .select('status')
    .eq('company_id', user.company_id)
    .eq('badge_type', 'corporate')
    .eq('status', 'verified')
    .single()

  if (existingBadge) {
    return NextResponse.json(
      { error: '既に法人確認バッジを取得済みです' },
      { status: 409 },
    )
  }

  // 7. Check other-company duplicate (same corporate number already verified)
  const { data: otherCompanyBadges } = await supabase
    .from('company_badges')
    .select('company_id, metadata')
    .eq('badge_type', 'corporate')
    .eq('status', 'verified')
    .neq('company_id', user.company_id)

  if (otherCompanyBadges && otherCompanyBadges.length > 0) {
    const hasDuplicate = otherCompanyBadges.some((badge) => {
      const meta = badge.metadata as Record<string, unknown> | null
      return meta?.corporateNumber === corporateNumber
    })
    if (hasDuplicate) {
      return NextResponse.json(
        { error: 'この法人番号は既に他の企業で認証済みです' },
        { status: 409 },
      )
    }
  }

  // 8. Call NTA API
  let ntaResult: Awaited<ReturnType<typeof lookupCorporateNumber>>
  try {
    ntaResult = await lookupCorporateNumber(corporateNumber)
  } catch {
    // NTA API error → fall back to manual review
    return await createManualReviewApplication(supabase, {
      companyId: user.company_id,
      userId: user.user_id,
      corporateNumber,
      reason: 'NTA API呼び出しに失敗しました',
    })
  }

  // NTA API returned an error (network/HTTP failure) → fall back to manual review
  if (ntaResult.error) {
    return await createManualReviewApplication(supabase, {
      companyId: user.company_id,
      userId: user.user_id,
      corporateNumber,
      reason: ntaResult.error,
    })
  }

  if (!ntaResult.found || !ntaResult.corporation) {
    return NextResponse.json(
      { error: '法人番号が見つかりません。番号を確認してください' },
      { status: 400 },
    )
  }

  const corp = ntaResult.corporation
  const companyId = user.company_id

  // 9. Closed corporation check
  if (CLOSED_PROCESS_CODES.includes(corp.process)) {
    return await createManualReviewApplication(supabase, {
      companyId: user.company_id,
      userId: user.user_id,
      corporateNumber,
      reason: '閉鎖法人のため自動照合不可',
      ntaResponse: corp,
      closedCorporation: true,
    })
  }

  // 10. Match corporate info
  const matchResult = matchCorporateInfo(
    corp.name,
    {
      prefecture: corp.prefectureName,
      city: corp.cityName,
      street: corp.streetNumber,
    },
    company.name,
    company.address,
  )

  const now = new Date().toISOString()
  const applicationId = generatePrefixedId(ID_PREFIXES.badgeApplication)

  const formData: Record<string, unknown> = {
    corporateNumber,
    ntaResponse: {
      name: corp.name,
      prefectureName: corp.prefectureName,
      cityName: corp.cityName,
      streetNumber: corp.streetNumber,
      kind: corp.kind,
      process: corp.process,
    },
    matchResult: {
      nameMatch: matchResult.nameMatch,
      addressMatch: matchResult.addressMatch,
      overall: matchResult.overall,
      details: matchResult.details,
    },
  }

  // 11. Branch on match result
  if (matchResult.overall === 'match') {
    // ── Auto-verification success ──────────────────────────────────────
    // Insert application as approved
    const { error: appError } = await supabase
      .from('badge_applications')
      .insert({
        id: applicationId,
        company_id: companyId,
        badge_type: 'corporate',
        status: 'approved',
        applicant_user_id: user.user_id,
        form_data: formData as unknown as Json,
        document_urls: [],
        reviewer_admin_id: null,
        reviewed_at: now,
        admin_notes: '国税庁API自動照合により承認',
        created_at: now,
        updated_at: now,
      })
      .select()
      .single()

    if (appError) {
      console.error('Failed to create badge application:', appError)
      return NextResponse.json(
        { error: 'Failed to create application' },
        { status: 500 },
      )
    }

    // Upsert company_badges to verified
    await supabase
      .from('company_badges')
      .upsert({
        id: generatePrefixedId(ID_PREFIXES.companyBadge),
        company_id: companyId,
        badge_type: 'corporate',
        status: 'verified',
        verified_at: now,
        expires_at: null,
        metadata: {
          corporateNumber,
          ntaCorporateName: corp.name,
          verifiedBy: 'auto',
        },
        created_at: now,
        updated_at: now,
      }, {
        onConflict: 'company_id,badge_type',
      })

    // Fire-and-forget billing hook with correct count
    getCompanyBadgeSummary(companyId)
      .then(({ verifiedCount }) => {
        return onBadgeApproved({
          companyId,
          badgeType: 'corporate',
          isFirstBadge: verifiedCount === 1,
          totalVerifiedCount: verifiedCount,
        })
      })
      .catch((err) => {
        console.error('[corporate-badge] Billing hook failed (non-blocking):', err)
      })

    return NextResponse.json({
      result: 'auto_verified',
      application: {
        id: applicationId,
        status: 'approved',
        badgeType: 'corporate',
      },
      badge: {
        status: 'verified',
        corporateNumber,
        ntaCorporateName: corp.name,
      },
    })
  }

  // ── Manual review (partial/mismatch) ─────────────────────────────────
  // Insert application as submitted
  const { error: appError } = await supabase
    .from('badge_applications')
    .insert({
      id: applicationId,
      company_id: user.company_id,
      badge_type: 'corporate',
      status: 'submitted',
      applicant_user_id: user.user_id,
      form_data: formData as unknown as Json,
      document_urls: [],
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (appError) {
    console.error('Failed to create badge application:', appError)
    return NextResponse.json(
      { error: 'Failed to create application' },
      { status: 500 },
    )
  }

  // Upsert company_badges to pending
  await supabase
    .from('company_badges')
    .upsert({
      id: generatePrefixedId(ID_PREFIXES.companyBadge),
      company_id: user.company_id,
      badge_type: 'corporate',
      status: 'pending',
      metadata: { corporateNumber },
      created_at: now,
      updated_at: now,
    }, {
      onConflict: 'company_id,badge_type',
    })

  return NextResponse.json({
    result: 'submitted_for_review',
    application: {
      id: applicationId,
      status: 'submitted',
      badgeType: 'corporate',
    },
    mismatchDetails: {
      nameMatch: matchResult.nameMatch,
      addressMatch: matchResult.addressMatch,
      ntaName: corp.name,
      companyName: company.name,
      ntaAddress: `${corp.prefectureName}${corp.cityName}${corp.streetNumber}`,
      companyAddress: company.address,
    },
  })
}

// ── Helper: create manual review application ────────────────────────────

async function createManualReviewApplication(
  supabase: ReturnType<typeof createAdminClient>,
  params: {
    companyId: string
    userId: string
    corporateNumber: string
    reason: string
    ntaResponse?: unknown
    closedCorporation?: boolean
  },
) {
  const now = new Date().toISOString()
  const applicationId = generatePrefixedId(ID_PREFIXES.badgeApplication)

  const formData: Record<string, unknown> = {
    corporateNumber: params.corporateNumber,
    manualReviewReason: params.reason,
    closedCorporation: params.closedCorporation ?? false,
  }
  if (params.ntaResponse) {
    formData.ntaResponse = params.ntaResponse
  }

  const { error: insertError } = await supabase
    .from('badge_applications')
    .insert({
      id: applicationId,
      company_id: params.companyId,
      badge_type: 'corporate',
      status: 'submitted',
      applicant_user_id: params.userId,
      form_data: formData as unknown as Json,
      document_urls: [],
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (insertError) {
    console.error('Failed to create manual review application:', insertError)
    return NextResponse.json(
      { error: 'Failed to create application' },
      { status: 500 },
    )
  }

  await supabase
    .from('company_badges')
    .upsert({
      id: generatePrefixedId(ID_PREFIXES.companyBadge),
      company_id: params.companyId,
      badge_type: 'corporate',
      status: 'pending',
      metadata: { corporateNumber: params.corporateNumber },
      created_at: now,
      updated_at: now,
    }, {
      onConflict: 'company_id,badge_type',
    })

  return NextResponse.json({
    result: 'submitted_for_review',
    application: {
      id: applicationId,
      status: 'submitted',
      badgeType: 'corporate',
    },
    reason: params.reason,
  })
}
