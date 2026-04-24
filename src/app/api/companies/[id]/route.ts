import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  buildRequiredStructuredAddressDetails,
  validateCompanyProfileMandatoryFields,
  validateUpdateCompanyInput,
} from '@/lib/companies/validation'
import {
  companyRowToResponse,
  companyRowToPublicResponse,
  type CompanyRow,
} from '@/lib/companies/helpers'
import {
  buildCompanyProfileDiff,
  buildCompanyProfileRevisionSummary,
  buildCompanyProfileUpdateFromSnapshot,
  buildRevisionSnapshotVersion,
  diffRequiresProfileRevisionReview,
  normalizeCompanyProfileSnapshot,
} from '@/lib/companies/profile-revisions'
import { getCompanyEditableProfileState } from '@/lib/companies/profile-revision-service'
import {
  parseLegacyAddressFallback,
  parseLegacyContactInfo,
  formatCompanyAddress,
  formatCompanyContactInfo,
} from '@/lib/companies/contact-address'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params
  const supabase = createAdminClient()
  const { data: company, error } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !company) {
    if (
      error &&
      !error.message?.includes('invalid input syntax') &&
      !error.message?.includes('no rows') &&
      !error.message?.includes('not found')
    ) {
      console.error('Company fetch failed:', error.message, {
        userId: user.user_id,
        companyId: id,
      })
    }
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  // Access control: own company or active only
  const isOwnCompany = user.company_id === company.id
  if (!isOwnCompany && company.status !== 'active') {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  // Own company: all fields / Other company: public fields only
  const responseData = isOwnCompany
    ? companyRowToResponse(company)
    : companyRowToPublicResponse(company)

  if (isOwnCompany && user.role === 'admin') {
    const { activeRevisionSummary } = await getCompanyEditableProfileState(
      supabase,
      company as CompanyRow,
    )

    return NextResponse.json({
      company: responseData,
      profileRevisionSummary: activeRevisionSummary,
    })
  }

  return NextResponse.json({ company: responseData })
}

export async function PATCH(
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
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params

  // Own company check
  if (user.company_id !== id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Admin role check
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Admin role required' },
      { status: 403 }
    )
  }

  // Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const editableSnapshotVersion =
    body && typeof body === 'object' && typeof (body as { editableSnapshotVersion?: unknown }).editableSnapshotVersion === 'string'
      ? (body as { editableSnapshotVersion: string }).editableSnapshotVersion
      : null

  const validated = validateUpdateCompanyInput(body)
  if ('error' in validated) {
    return NextResponse.json(validated, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: currentCompanyData, error: currentCompanyError } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single()

  if (currentCompanyError || !currentCompanyData) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const currentCompany = currentCompanyData as CompanyRow
  const {
    approvedSnapshot,
    editableSnapshot,
    editableSnapshotVersion: currentEditableSnapshotVersion,
    pendingRevision,
    latestRejectedRevision,
  } = await getCompanyEditableProfileState(supabase, currentCompany)

  if (
    currentCompany.status !== 'provisional' &&
    editableSnapshotVersion !== currentEditableSnapshotVersion
  ) {
    return NextResponse.json(
      {
        error: '別の画面で会社情報の編集状態が更新されました。再読み込みしてやり直してください',
      },
      { status: 409 },
    )
  }

  const fallbackAddress = parseLegacyAddressFallback(
    editableSnapshot.address,
    editableSnapshot.prefecture ?? null,
  )
  const fallbackContact = parseLegacyContactInfo(editableSnapshot.contactInfo)
  const nextSnapshot = normalizeCompanyProfileSnapshot(editableSnapshot)

  if (validated.name !== undefined) nextSnapshot.name = validated.name
  if (validated.constructionLicenseNumber !== undefined) {
    nextSnapshot.constructionLicenseNumber = validated.constructionLicenseNumber
  }
  if (validated.websiteUrl !== undefined) nextSnapshot.websiteUrl = validated.websiteUrl
  if (validated.instagramUrl !== undefined) nextSnapshot.instagramUrl = validated.instagramUrl
  if (validated.xUrl !== undefined) nextSnapshot.xUrl = validated.xUrl
  if (validated.facebookUrl !== undefined) nextSnapshot.facebookUrl = validated.facebookUrl
  if (validated.capitalAmount !== undefined) nextSnapshot.capitalAmount = validated.capitalAmount
  if (validated.foundedYear !== undefined) nextSnapshot.foundedYear = validated.foundedYear
  if (validated.employeeCount !== undefined) nextSnapshot.employeeCount = validated.employeeCount
  if (validated.serviceAreaPrefectures !== undefined) {
    nextSnapshot.serviceAreaPrefectures = [...validated.serviceAreaPrefectures].sort((left, right) =>
      left.localeCompare(right, 'ja'),
    )
  }
  if (validated.businessCategoryLargeCodes !== undefined) {
    nextSnapshot.businessCategoryLargeCodes = [...validated.businessCategoryLargeCodes].sort(
      (left, right) => left.localeCompare(right, 'ja'),
    )
  }
  if (validated.businessCategorySmallCodes !== undefined) {
    nextSnapshot.businessCategorySmallCodes = [...validated.businessCategorySmallCodes].sort(
      (left, right) => left.localeCompare(right, 'ja'),
    )
  }
  if (validated.strengths !== undefined) nextSnapshot.strengths = validated.strengths
  if (validated.specialties !== undefined) nextSnapshot.specialties = validated.specialties
  if (validated.invoiceRegistrationNumber !== undefined) {
    nextSnapshot.invoiceRegistrationNumber = validated.invoiceRegistrationNumber
  }

  const hasAddressUpdate =
    validated.address !== undefined ||
    validated.postalCode !== undefined ||
    validated.prefecture !== undefined ||
    validated.city !== undefined ||
    validated.streetAddress !== undefined ||
    validated.building !== undefined

  const hasExplicitStructuredAddressUpdate =
    validated.postalCode !== undefined ||
    validated.prefecture !== undefined ||
    validated.city !== undefined ||
    validated.streetAddress !== undefined ||
    validated.building !== undefined

  const hasContactUpdate =
    validated.contactInfo !== undefined ||
    validated.contactPhone !== undefined ||
    validated.contactEmail !== undefined ||
    validated.contactPerson !== undefined ||
    validated.contactNotes !== undefined

  const hasExplicitStructuredContactUpdate =
    validated.contactPhone !== undefined ||
    validated.contactEmail !== undefined ||
    validated.contactPerson !== undefined ||
    validated.contactNotes !== undefined

  if (hasAddressUpdate) {
    const baseAddress = {
      postalCode: editableSnapshot.postalCode ?? fallbackAddress.postalCode,
      prefecture: editableSnapshot.prefecture ?? fallbackAddress.prefecture,
      city: editableSnapshot.city ?? fallbackAddress.city,
      streetAddress: editableSnapshot.streetAddress ?? fallbackAddress.streetAddress,
      building: editableSnapshot.building ?? null,
    }
    const parsedAddress =
      validated.address !== undefined
        ? parseLegacyAddressFallback(validated.address, validated.prefecture ?? null)
        : null

    const nextAddress = {
      postalCode:
        validated.postalCode !== undefined
          ? validated.postalCode
          : parsedAddress?.postalCode ?? baseAddress.postalCode,
      prefecture:
        validated.prefecture !== undefined
          ? validated.prefecture
          : parsedAddress?.prefecture ?? baseAddress.prefecture,
      city: validated.city !== undefined ? validated.city : baseAddress.city,
      streetAddress:
        validated.streetAddress !== undefined
          ? validated.streetAddress
          : parsedAddress?.streetAddress ?? baseAddress.streetAddress,
      building:
        validated.building !== undefined ? validated.building : baseAddress.building,
    }

    if (hasExplicitStructuredAddressUpdate) {
      const details = buildRequiredStructuredAddressDetails({
        prefecture: nextAddress.prefecture,
        city: nextAddress.city,
        streetAddress: nextAddress.streetAddress,
      })
      if (details) {
        return NextResponse.json(
          {
            error: 'Structured address is incomplete',
            details,
          },
          { status: 400 }
        )
      }
    }

    nextSnapshot.postalCode = nextAddress.postalCode
    nextSnapshot.prefecture = nextAddress.prefecture
    nextSnapshot.city = nextAddress.city
    nextSnapshot.streetAddress = nextAddress.streetAddress
    nextSnapshot.building = nextAddress.building
    nextSnapshot.address =
      validated.address !== undefined && !hasExplicitStructuredAddressUpdate
        ? validated.address
        : formatCompanyAddress(nextAddress, validated.address ?? editableSnapshot.address)
  }

  if (hasContactUpdate) {
    const baseContact = {
      contactPhone: editableSnapshot.contactPhone ?? fallbackContact.contactPhone,
      contactEmail: editableSnapshot.contactEmail ?? fallbackContact.contactEmail,
      contactPerson: editableSnapshot.contactPerson ?? fallbackContact.contactPerson,
      contactNotes: editableSnapshot.contactNotes ?? fallbackContact.contactNotes,
    }
    const parsedContact =
      validated.contactInfo !== undefined
        ? parseLegacyContactInfo(validated.contactInfo)
        : null

    const nextContact = {
      contactPhone:
        validated.contactPhone !== undefined
          ? validated.contactPhone
          : parsedContact?.contactPhone ?? baseContact.contactPhone,
      contactEmail:
        validated.contactEmail !== undefined
          ? validated.contactEmail
          : parsedContact?.contactEmail ?? baseContact.contactEmail,
      contactPerson:
        validated.contactPerson !== undefined
          ? validated.contactPerson
          : parsedContact?.contactPerson ?? baseContact.contactPerson,
      contactNotes:
        validated.contactNotes !== undefined
          ? validated.contactNotes
          : parsedContact?.contactNotes ?? baseContact.contactNotes,
    }

    nextSnapshot.contactPhone = nextContact.contactPhone
    nextSnapshot.contactEmail = nextContact.contactEmail
    nextSnapshot.contactPerson = nextContact.contactPerson
    nextSnapshot.contactNotes = nextContact.contactNotes
    nextSnapshot.contactInfo =
      validated.contactInfo !== undefined && !hasExplicitStructuredContactUpdate
        ? validated.contactInfo
        : formatCompanyContactInfo(
            nextContact,
            validated.contactInfo ?? editableSnapshot.contactInfo,
          )
  }

  const mandatoryFailure = validateCompanyProfileMandatoryFields(nextSnapshot)
  if (mandatoryFailure) {
    return NextResponse.json(mandatoryFailure, { status: 400 })
  }

  if (currentCompany.status === 'provisional') {
    const updateData = buildCompanyProfileUpdateFromSnapshot(nextSnapshot)
    const { data: company, error } = await supabase
      .from('companies')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error || !company) {
      console.error('Company update failed:', error?.message, {
        userId: user.user_id,
        companyId: id,
      })
      return NextResponse.json(
        { error: 'Failed to update company' },
        { status: 500 },
      )
    }

    return NextResponse.json({
      company: companyRowToResponse(company as CompanyRow),
      submissionResult: 'direct_update',
    })
  }

  const diff = buildCompanyProfileDiff(approvedSnapshot, nextSnapshot)

  if (
    diff.length > 0 &&
    !diffRequiresProfileRevisionReview(diff) &&
    !pendingRevision
  ) {
    const updateData = buildCompanyProfileUpdateFromSnapshot(nextSnapshot)
    const { data: company, error } = await supabase
      .from('companies')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error || !company) {
      console.error('Company direct update failed:', error?.message, {
        userId: user.user_id,
        companyId: id,
      })
      return NextResponse.json({ error: 'Failed to update company' }, { status: 500 })
    }

    return NextResponse.json({
      company: companyRowToResponse(company as CompanyRow),
      submissionResult: 'direct_update',
    })
  }

  if (diff.length === 0) {
    if (pendingRevision) {
      const { error } = await (supabase as unknown as {
        from: (table: string) => {
          delete: () => {
            eq: (column: string, value: string) => Promise<{ error: { message?: string } | null }>
          }
        }
      })
        .from('company_profile_revisions')
        .delete()
        .eq('id', pendingRevision.id)

      if (error) {
        console.error('Company revision clear failed:', error.message, {
          userId: user.user_id,
          companyId: id,
          revisionId: pendingRevision.id,
        })
        return NextResponse.json(
          { error: 'Failed to clear pending company revision' },
          { status: 500 },
        )
      }
    } else if (latestRejectedRevision) {
      const { error } = await (supabase as unknown as {
        from: (table: string) => {
          update: (values: Record<string, unknown>) => {
            eq: (column: string, value: string) => Promise<{ error: { message?: string } | null }>
          }
        }
      })
        .from('company_profile_revisions')
        .update({
          overlay_dismissed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', latestRejectedRevision.id)

      if (error) {
        console.error('Company rejected overlay dismiss failed:', error.message, {
          userId: user.user_id,
          companyId: id,
          revisionId: latestRejectedRevision.id,
        })
        return NextResponse.json(
          { error: 'Failed to dismiss rejected company revision overlay' },
          { status: 500 },
        )
      }
    }

    return NextResponse.json({
      company: companyRowToResponse(currentCompany),
      submissionResult:
        pendingRevision || latestRejectedRevision ? 'pending_cleared' : 'direct_update',
    })
  }

  const now = new Date().toISOString()
  const diffJson = diff.map((item) => ({
    field: item.field,
    label: item.label,
    oldValue: item.oldValue,
    newValue: item.newValue,
  }))
  const changedFields = diff.map((item) => item.field)

  if (pendingRevision) {
    const nextRevisionVersion = pendingRevision.revision_version + 1
    const { data: revision, error } = await (supabase as unknown as {
      from: (table: string) => {
        update: (values: Record<string, unknown>) => {
          eq: (column: string, value: string) => {
            eq: (column: string, value: number) => {
              select: (columns: string) => {
                single: () => Promise<{ data: unknown; error: { message?: string } | null }>
              }
            }
          }
        }
      }
    })
      .from('company_profile_revisions')
      .update({
        proposed_profile_json: nextSnapshot,
        diff_json: diffJson,
        changed_fields: changedFields,
        profile_base_hash: currentCompany.profile_base_hash,
        revision_version: nextRevisionVersion,
        editable_snapshot_version: buildRevisionSnapshotVersion(
          pendingRevision.id,
          nextRevisionVersion,
        ),
        updated_at: now,
      })
      .eq('id', pendingRevision.id)
      .eq('revision_version', pendingRevision.revision_version)
      .select('*')
      .single()

    if (error || !revision) {
      if (error?.message?.includes('0 rows')) {
        return NextResponse.json(
          {
            error:
              '別の画面で会社情報の編集状態が更新されました。再読み込みしてやり直してください',
          },
          { status: 409 },
        )
      }

      console.error('Company revision update failed:', error?.message, {
        userId: user.user_id,
        companyId: id,
        revisionId: pendingRevision.id,
      })
      return NextResponse.json(
        { error: 'Failed to update company revision' },
        { status: 500 },
      )
    }

    return NextResponse.json({
      company: companyRowToResponse(currentCompany),
      submissionResult: 'pending_updated',
      profileRevisionSummary: buildCompanyProfileRevisionSummary(
        revision as never,
      ),
    })
  }

  const revisionId = `cpr_${randomUUID().replace(/-/g, '')}`

  if (latestRejectedRevision) {
    const { error } = await (supabase as unknown as {
      from: (table: string) => {
        update: (values: Record<string, unknown>) => {
          eq: (column: string, value: string) => Promise<{ error: { message?: string } | null }>
        }
      }
    })
      .from('company_profile_revisions')
      .update({
        overlay_dismissed_at: now,
        updated_at: now,
      })
      .eq('id', latestRejectedRevision.id)

    if (error) {
      console.error('Company rejected overlay dismiss failed:', error.message, {
        userId: user.user_id,
        companyId: id,
        revisionId: latestRejectedRevision.id,
      })
      return NextResponse.json(
        { error: 'Failed to dismiss previous rejected revision' },
        { status: 500 },
      )
    }
  }

  const revisionPayload = {
    id: revisionId,
    company_id: id,
    requested_by_user_id: user.user_id,
    status: 'pending_review',
    changed_fields: changedFields,
    diff_json: diffJson,
    proposed_profile_json: nextSnapshot,
    revision_version: 1,
    editable_snapshot_version: buildRevisionSnapshotVersion(revisionId, 1),
    profile_base_hash: currentCompany.profile_base_hash,
    created_at: now,
    updated_at: now,
  }

  const { data: insertedRevision, error: insertError } = await (supabase as unknown as {
    from: (table: string) => {
      insert: (values: Record<string, unknown>) => {
        select: (columns: string) => {
          single: () => Promise<{ data: unknown; error: { message?: string } | null }>
        }
      }
    }
  })
    .from('company_profile_revisions')
    .insert(revisionPayload)
    .select('*')
    .single()

  if (insertError || !insertedRevision) {
    console.error('Company revision create failed:', insertError?.message, {
      userId: user.user_id,
      companyId: id,
    })
    return NextResponse.json(
      { error: 'Failed to create company revision' },
      { status: 500 },
    )
  }

  return NextResponse.json({
    company: companyRowToResponse(currentCompany),
    submissionResult: 'pending_created',
    profileRevisionSummary: buildCompanyProfileRevisionSummary(
      insertedRevision as never,
    ),
  })
}
