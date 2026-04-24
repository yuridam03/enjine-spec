import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateUpdateConstructionRecordInput } from '@/lib/construction-records/validation'
import { constructionRecordRowToResponse } from '@/lib/construction-records/helpers'
import { isValidPrefixedId } from '@/lib/id'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; recordId: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const { id, recordId } = await params

  // 0. ID format check
  if (!isValidPrefixedId(id) || !isValidPrefixedId(recordId)) {
    return NextResponse.json(
      { error: 'Construction record not found' },
      { status: 404 }
    )
  }

  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. Phone verified check
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 3. Company membership check
  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 }
    )
  }

  // 4. Owner check
  if (id !== user.user_id) {
    return NextResponse.json(
      { error: 'Forbidden' },
      { status: 403 }
    )
  }

  // 5. Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateUpdateConstructionRecordInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 6. Update
  const supabase = createAdminClient()

  try {
    const updateData: Record<string, unknown> = {}
    if (validated.content !== undefined) updateData.content = validated.content
    if (validated.count !== undefined) updateData.count = validated.count
    if (validated.yearsOfExperience !== undefined) {
      updateData.years_of_experience = validated.yearsOfExperience
    }

    const { data, error } = await supabase
      .from('construction_records')
      .update(updateData)
      .eq('id', recordId)
      .eq('user_id', id)
      .select('*')
      .single()

    if (error) {
      // Record not found (PGRST116 = no rows returned)
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Construction record not found' },
          { status: 404 }
        )
      }
      console.error('Failed to update construction record:', error.message, {
        userId: user.user_id,
        recordId: recordId,
      })
      return NextResponse.json(
        { error: 'Failed to update construction record' },
        { status: 500 }
      )
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Construction record not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      constructionRecord: constructionRecordRowToResponse(data),
    })
  } catch {
    return NextResponse.json(
      { error: 'Failed to update construction record' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; recordId: string }> }
) {
  const { id, recordId } = await params

  // 0. ID format check
  if (!isValidPrefixedId(id) || !isValidPrefixedId(recordId)) {
    return NextResponse.json(
      { error: 'Construction record not found' },
      { status: 404 }
    )
  }

  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. Phone verified check
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 3. Company membership check
  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 }
    )
  }

  // 4. Owner check
  if (id !== user.user_id) {
    return NextResponse.json(
      { error: 'Forbidden' },
      { status: 403 }
    )
  }

  // 5. Delete
  const supabase = createAdminClient()

  try {
    const { data, error } = await supabase
      .from('construction_records')
      .delete()
      .eq('id', recordId)
      .eq('user_id', id)
      .select('id')
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Construction record not found' },
          { status: 404 }
        )
      }
      console.error('Failed to delete construction record:', error.message, {
        userId: user.user_id,
        recordId: recordId,
      })
      return NextResponse.json(
        { error: 'Failed to delete construction record' },
        { status: 500 }
      )
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Construction record not found' },
        { status: 404 }
      )
    }

    return new NextResponse(null, { status: 204 })
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete construction record' },
      { status: 500 }
    )
  }
}
